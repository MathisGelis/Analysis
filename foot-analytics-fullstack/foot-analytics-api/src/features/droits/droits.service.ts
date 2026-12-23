// src/features/droits/droits.service.ts
//
// Exercice des droits des personnes (RGPD) par l'administrateur : retrouver une personne, exporter tout ce que l'app sait d'elle
// (droit d'acces et portabilite), l'effacer (droit a l'effacement ; une opposition a le meme effet : la personne n'est plus traitee).
// Joueur : fiche anonymisee comme par la purge de conservation, blessures, notes et saisies supprimees, lignes de feuilles et
// evenements anonymises, presences et plans de jeu epures. Compte : suppression avec ses sessions, nom retire de ses exercices.
// Chaque export et chaque effacement laisse une trace au journal d'audit (identifiants techniques, jamais de nom).

import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";

import type { ActeurAudit } from "@/features/audit/journal-audit.service";
import { JournalAuditService } from "@/features/audit/journal-audit.service";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { ObservationAdversaire } from "@/features/apres-match/observation-adversaire.entity";
import { RapportScouting } from "@/features/scouting/rapport-scouting.entity";
import { Session } from "@/features/auth/session.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { anonymisationJoueur, cleFeuille, NOM_ANONYME } from "@/features/conservation/conservation";
import { DemandeDroit } from "@/features/demandes-droits/demande-droit.entity";
import { EffacementsService } from "@/features/effacements/effacements.service";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Exercice } from "@/features/exercices/exercice.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { StatJoueurEquipe } from "@/features/joueurs/stat-joueur-equipe.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Match } from "@/features/matchs/match.entity";
import { Tactique } from "@/features/tactiques/tactique.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { cleNom } from "@/features/acces/mineurs";

import { formesDuNom, retirerNom, retirerNomDe } from "./retirer-nom";

const PAQUET = 500;
const paquets = <T>(liste: readonly T[]): T[][] => {
  const sortie: T[][] = [];
  for (let i = 0; i < liste.length; i += PAQUET) sortie.push(liste.slice(i, i + PAQUET));
  return sortie;
};
const NUL = null as never;

/** Echappe les jokers de LIKE (% et _) : une recherche de deux caracteres ne doit pas lister toute la base. */
const echapper = (t: string): string => t.replace(/[\\%_]/g, (c) => `\\${c}`);

export interface ResultatRecherche {
  id: string;
  nom: string;
  prenom: string | null;
  clubId: string | null;
  /** Joueur : licence ; compte : identifiant de connexion. */
  reference: string | null;
  anonymise?: boolean;
}

/** Ce qui est touche par un effacement (ou le serait, en apercu), table par table : des nombres seulement. */
export type BilanEffacement = Record<string, number>;

@Injectable()
export class DroitsService {
  private readonly log = new Logger(DroitsService.name);

  constructor(
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    @InjectRepository(Utilisateur) private users: Repository<Utilisateur>,
    @InjectRepository(Session) private sessions: Repository<Session>,
    @InjectRepository(Blessure) private blessures: Repository<Blessure>,
    @InjectRepository(NoteJoueurMatch) private notes: Repository<NoteJoueurMatch>,
    @InjectRepository(StatJoueurEquipe) private saisies: Repository<StatJoueurEquipe>,
    @InjectRepository(Composition) private compos: Repository<Composition>,
    @InjectRepository(EvenementMatch) private evenements: Repository<EvenementMatch>,
    @InjectRepository(EvenementDirect) private direct: Repository<EvenementDirect>,
    @InjectRepository(Entrainement) private seances: Repository<Entrainement>,
    @InjectRepository(Tactique) private tactiques: Repository<Tactique>,
    @InjectRepository(Match) private matchs: Repository<Match>,
    @InjectRepository(Exercice) private exercices: Repository<Exercice>,
    @InjectRepository(JournalAudit) private audit: Repository<JournalAudit>,
    private journal: JournalAuditService,
    private effacements: EffacementsService,
    @InjectRepository(BilanMatch) private bilansMatch: Repository<BilanMatch>,
    @InjectRepository(ObservationAdversaire) private observations: Repository<ObservationAdversaire>,
    @InjectRepository(RapportScouting) private rapports: Repository<RapportScouting>,
    @InjectRepository(DemandeDroit) private demandes: Repository<DemandeDroit>,
  ) {}

  /** Une trace d'audit ; `noter` n'echoue jamais, on verifie donc qu'elle est bien en base et on le dit sinon (sans donnee personnelle). */
  private async tracer(action: string, trace: Parameters<JournalAuditService["noter"]>[1]): Promise<void> {
    const avant = await this.audit.count({ where: { action } });
    await this.journal.noter(action, trace);
    if ((await this.audit.count({ where: { action } })) <= avant)
      this.log.error(`Trace d'audit non ecrite : ${action}. Verifier le journal d'audit.`);
  }

  /* ------------------------------ Recherche ------------------------------ */

  async chercherJoueurs(q: string): Promise<ResultatRecherche[]> {
    const t = q.trim().toLowerCase();
    if (t.length < 2) throw new BadRequestException("Tape au moins deux lettres du nom ou du prénom, ou un numéro de licence.");
    const lignes = await this.joueurs
      .createQueryBuilder("j")
      .where(
        "LOWER(j.nom) LIKE :q ESCAPE '\\' OR LOWER(COALESCE(j.prenom, '')) LIKE :q ESCAPE '\\' OR LOWER(COALESCE(j.licence, '')) LIKE :q ESCAPE '\\'",
        { q: `%${echapper(t)}%` },
      )
      .orderBy("j.nom", "ASC")
      .limit(30)
      .getMany();
    return lignes.map((j) => ({
      id: j.id,
      nom: j.nom,
      prenom: j.prenom ?? null,
      clubId: j.clubId ?? null,
      reference: j.licence ?? null,
      anonymise: j.nom === NOM_ANONYME,
    }));
  }

  async chercherComptes(q: string): Promise<ResultatRecherche[]> {
    const t = q.trim().toLowerCase();
    if (t.length < 2) throw new BadRequestException("Tape au moins deux lettres du nom ou de l'identifiant.");
    const lignes = await this.users
      .createQueryBuilder("u")
      .where("LOWER(u.nom) LIKE :q ESCAPE '\\' OR LOWER(u.prenom) LIKE :q ESCAPE '\\' OR LOWER(u.login) LIKE :q ESCAPE '\\'", {
        q: `%${echapper(t)}%`,
      })
      .orderBy("u.nom", "ASC")
      .limit(30)
      .getMany();
    return lignes.map((u) => ({ id: u.id, nom: u.nom, prenom: u.prenom, clubId: u.clubId ?? null, reference: u.login }));
  }

  /* ------------------------- Ce qui concerne un joueur ------------------------- */

  private async joueur(id: string): Promise<Joueur> {
    const j = await this.joueurs.findOne({ where: { id } });
    if (!j) throw new NotFoundException("Joueur introuvable.");
    return j;
  }

  /**
   * Les lignes de feuilles de match (compositions) et les evenements de feuille qui designent ce joueur, dans les matchs de son club
   * ET de ses anciens clubs. Une ligne est prise par licence (dans tous les matchs : la licence suit le joueur) ; sans licence sur la
   * ligne, ou sans licence pour le joueur, par club + nom + prenom. Une ligne dont la licence est differente de celle du joueur n'est
   * jamais prise (homonyme). Les anciens clubs se lisent sur les lignes portant sa licence. Un evenement est pris par le nom ecrit
   * dans `joueur` ou `joueur2`, dans les matchs de ces clubs : `champs` dit lequel designe le joueur, pour ne toucher que celui-la.
   */
  private async feuillesDe(j: Joueur): Promise<{
    compos: Composition[];
    composParLicence: number;
    evenements: { evenement: EvenementMatch; joueur: boolean; joueur2: boolean }[];
    clubs: string[];
    matchIds: string[];
  }> {
    const vide = { compos: [], composParLicence: 0, evenements: [], clubs: [] as string[], matchIds: [] as string[] };
    if (j.nom === NOM_ANONYME || (!j.clubId && !j.licence)) return vide;
    // Les anciens clubs : le cote de chaque ligne portant sa licence.
    const clubs = new Set<string>(j.clubId ? [j.clubId] : []);
    const lignesLicence = j.licence ? await this.compos.find({ where: { licence: j.licence } }) : [];
    if (lignesLicence.length) {
      const ids = [...new Set(lignesLicence.map((c) => c.matchId))];
      for (const lot of paquets(ids))
        for (const m of await this.matchs.find({ where: { id: In(lot) }, select: { id: true, clubDom: true, clubExt: true } })) {
          for (const c of lignesLicence.filter((x) => x.matchId === m.id)) clubs.add(c.cote === "dom" ? m.clubDom : m.clubExt);
        }
    }
    if (clubs.size === 0) return vide;
    const matchs = await this.matchs.find({
      where: [{ clubDom: In([...clubs]) }, { clubExt: In([...clubs]) }],
      select: { id: true, clubDom: true, clubExt: true },
    });
    // Club actuel : tous ses matchs. Anciens clubs : seulement les matchs ou sa licence figure (sinon, un homonyme de cet ancien
    // club, d'une autre saison, serait efface : l'effacement est irreversible).
    const matchsDeSaLicence = new Set(lignesLicence.map((c) => c.matchId));
    const club = (matchId: string, cote: string | null | undefined): string | null => {
      const m = matchs.find((x) => x.id === matchId);
      const c = cote === "dom" ? m?.clubDom : cote === "ext" ? m?.clubExt : null;
      if (!c || !clubs.has(c)) return null;
      return c === j.clubId || matchsDeSaLicence.has(matchId) ? c : null;
    };
    const parId = new Map(matchs.map((m) => [m.id, m]));
    const noms = (c: string) => new Set([cleNom(`${j.nom} ${j.prenom ?? ""}`), cleNom(`${j.prenom ?? ""} ${j.nom}`)]).has(c);
    const compos: Composition[] = [];
    let composParLicence = 0;
    const evenements: { evenement: EvenementMatch; joueur: boolean; joueur2: boolean }[] = [];
    const vus = new Set<string>();
    // Toutes les lignes portant sa licence, meme dans un match hors de ses clubs connus (ils y sont deja : les clubs viennent d'elles).
    for (const c of lignesLicence) {
      if (parId.has(c.matchId) && !vus.has(c.id)) {
        vus.add(c.id);
        compos.push(c);
        composParLicence++;
      }
    }
    for (const lot of paquets(matchs.map((m) => m.id))) {
      for (const c of await this.compos.find({ where: { matchId: In(lot) } })) {
        if (vus.has(c.id)) continue;
        const dub = club(c.matchId, c.cote);
        if (!dub) continue;
        if (j.licence && c.licence && c.licence !== j.licence) continue; // homonyme : une autre licence
        if ((!c.licence || !j.licence) && cleFeuille(dub, c.nom, c.prenom) === cleFeuille(dub, j.nom, j.prenom)) {
          vus.add(c.id);
          compos.push(c);
        }
      }
      for (const e of await this.evenements.find({ where: { matchId: In(lot) } })) {
        if (!club(e.matchId, e.equipe)) continue;
        const joueur = noms(cleNom(e.joueur));
        const joueur2 = !!e.joueur2 && noms(cleNom(e.joueur2));
        if (joueur || joueur2) evenements.push({ evenement: e, joueur, joueur2 });
      }
    }
    return { compos, composParLicence, evenements, clubs: [...clubs], matchIds: matchs.map((m) => m.id) };
  }

  /**
   * Les textes libres qui citent ce joueur par son nom complet : bilans et observations d'apres-match des matchs de ses clubs, et
   * rapports de scouting (commentaires, capitaine, suspendus, joueurs cles, forces, faiblesses, resultats, dernier onze). `maj` dit
   * ce que l'effacement ecrirait ; l'export ne donne que l'endroit (les textes peuvent citer d'autres personnes).
   */
  private async textesLibres(j: Joueur, matchIds: string[]) {
    const formes = formesDuNom(j.nom, j.prenom);
    const sortie: { table: string; id: string; champs: string[]; maj: Record<string, unknown> }[] = [];
    if (formes.length === 0 || j.nom === NOM_ANONYME) return sortie;
    const nettoyer = (ligne: object, champs: string[]) => {
      const trouves: string[] = [];
      const maj: Record<string, unknown> = {};
      for (const champ of champs) {
        const v = (ligne as Record<string, unknown>)[champ];
        if (v == null) continue;
        const r = retirerNomDe(v, formes);
        if (r.nombre > 0) {
          trouves.push(champ);
          maj[champ] = r.valeur;
        }
      }
      return { trouves, maj };
    };
    for (const lot of paquets(matchIds)) {
      for (const b of await this.bilansMatch.find({ where: { matchId: In(lot) } })) {
        const r = nettoyer(b, ["positifs", "aTravailler", "bilan"]);
        if (r.trouves.length) sortie.push({ table: "bilansDApresMatch", id: b.id, champs: r.trouves, maj: r.maj });
      }
      for (const o of await this.observations.find({ where: { matchId: In(lot) } })) {
        const r = nettoyer(o, ["valeurs"]);
        if (r.trouves.length) sortie.push({ table: "observationsSurAdversaire", id: o.id, champs: r.trouves, maj: r.maj });
      }
    }
    for (const rapport of await this.rapports.find({
      select: {
        id: true,
        commentaires: true,
        capitaine: true,
        joueursSuspendus: true,
        joueursCles: true,
        forces: true,
        faiblesses: true,
        resultats: true,
        dernier11: true,
      },
    })) {
      const r = nettoyer(rapport, [
        "commentaires",
        "capitaine",
        "joueursSuspendus",
        "joueursCles",
        "forces",
        "faiblesses",
        "resultats",
        "dernier11",
      ]);
      // Une liste de noms : une entree qui n'est plus qu'« Anonyme » disparait ; un capitaine devenu « Anonyme » est vide.
      for (const champ of ["joueursSuspendus", "joueursCles"]) {
        if (Array.isArray(r.maj[champ])) r.maj[champ] = (r.maj[champ] as string[]).filter((x) => x.trim() !== "Anonyme");
      }
      if (r.maj.capitaine === "Anonyme") r.maj.capitaine = null;
      if (r.trouves.length) sortie.push({ table: "rapportsDeScouting", id: rapport.id, champs: r.trouves, maj: r.maj });
    }
    return sortie;
  }

  private async autresDonneesJoueur(id: string) {
    // Les listes d'identifiants (presents, plans de jeu) sont filtrees en base par LIKE, puis verifiees en memoire : pas de balayage
    // complet des tables a chaque clic.
    const contient = echapper(id);
    const [blessures, notes, saisies, direct, seances, tactiques] = await Promise.all([
      this.blessures.find({ where: { joueurId: id } }),
      this.notes.find({ where: { joueurId: id } }),
      this.saisies.find({ where: { joueurId: id } }),
      this.direct.find({ where: [{ joueurId: id }, { joueur2Id: id }] }),
      this.seances
        .createQueryBuilder("s")
        .where("s.joueursPresents LIKE :id ESCAPE '\\'", { id: `%${contient}%` })
        .getMany(),
      this.tactiques
        .createQueryBuilder("t")
        .where(
          "t.titulaires LIKE :id ESCAPE '\\' OR t.remplacants LIKE :id ESCAPE '\\' OR t.capitaineId = :brut OR t.numeros LIKE :id ESCAPE '\\'",
          {
            id: `%${contient}%`,
            brut: id,
          },
        )
        .getMany(),
    ]);
    return {
      blessures,
      notes,
      saisies,
      direct,
      seances: seances.filter((s) => (s.joueursPresents ?? []).includes(id)),
      tactiques: tactiques.filter(
        (t) =>
          (t.titulaires ?? []).includes(id) || (t.remplacants ?? []).includes(id) || t.capitaineId === id || (t.numeros && id in t.numeros),
      ),
    };
  }

  /** Ce qu'un compte a ecrit : bilans, observations, notes, evenements du direct, comptes crees, rapports de scouting signes de son nom. */
  private async contenuEcritPar(id: string, u: Utilisateur) {
    const [bilans, observations, notes, direct, comptesCrees] = await Promise.all([
      this.bilansMatch.find({ where: { auteurId: id }, select: { id: true, matchId: true } }),
      this.observations.find({ where: { auteurId: id }, select: { id: true, matchId: true, adversaireId: true } }),
      this.notes.find({ where: { auteurId: id }, select: { id: true, matchId: true } }),
      this.direct.find({ where: { auteurId: id }, select: { id: true, matchId: true, type: true, minute: true } }),
      this.users.count({ where: { createdById: id } }),
    ]);
    const formes = formesDuNom(u.nom, u.prenom);
    const signes =
      formes.length && u.clubId
        ? (await this.rapports.find({ where: { clubId: u.clubId } })).filter((r) => r.auteur && retirerNom(r.auteur, formes).nombre > 0)
        : [];
    return {
      bilansDApresMatch: bilans.map((b) => ({ id: b.id, matchId: b.matchId })),
      observationsSurAdversaire: observations.map((o) => ({ id: o.id, matchId: o.matchId, adversaireId: o.adversaireId })),
      notesDeJoueurs: notes.map((n) => ({ id: n.id, matchId: n.matchId })),
      evenementsDuDirect: direct.map((e) => ({ id: e.id, matchId: e.matchId, type: e.type, minute: e.minute })),
      comptesCrees,
      rapportsDeScoutingSignes: signes.map((r) => r.id),
    };
  }

  /* -------------------------------- Export -------------------------------- */

  async exporterJoueur(acteur: ActeurAudit, id: string) {
    const j = await this.joueur(id);
    const [feuilles, autres] = await Promise.all([this.feuillesDe(j), this.autresDonneesJoueur(id)]);
    const textes = await this.textesLibres(j, feuilles.matchIds);
    const traces = await this.audit.find({ where: { cible: `joueur:${id}` }, order: { le: "DESC" }, take: 500 });
    await this.tracer("droits.export_joueur", { acteur, cible: `joueur:${id}`, cibleClubId: j.clubId ?? null });
    return {
      exporteLe: new Date().toISOString(),
      personne: "joueur",
      fiche: j,
      blessures: autres.blessures,
      notesApresMatch: autres.notes,
      saisiesButsEtPasses: autres.saisies,
      lignesDeFeuillesDeMatch: feuilles.compos,
      // Seul le champ qui designe cette personne, jamais le nom de l'autre joueur ni le motif (autres personnes).
      evenementsDeFeuillesDeMatch: feuilles.evenements.map((x) => ({
        id: x.evenement.id,
        matchId: x.evenement.matchId,
        type: x.evenement.type,
        sousType: x.evenement.sousType,
        minute: x.evenement.minute,
        role: x.joueur ? "joueur" : "second joueur",
      })),
      // Les textes libres qui le citent par son nom complet : l'endroit seulement (un texte peut citer d'autres personnes ; il se
      // communique sur demande, apres relecture). Un nom de famille seul n'est pas cherche.
      textesLibresQuiLeCitent: textes.map(({ table, id: ligne, champs }) => ({ table, id: ligne, champs })),
      evenementsDuDirect: autres.direct,
      seancesOuIlEstPresent: autres.seances.map((s) => ({ id: s.id, date: s.date, theme: s.theme })),
      plansDeJeuOuIlFigure: autres.tactiques.map((t) => ({ id: t.id, equipeId: t.equipeId, matchId: t.matchId, formation: t.formation })),
      tracesDuJournal: traces.map((t) => ({ le: t.le, action: t.action })),
    };
  }

  async exporterCompte(acteur: ActeurAudit, id: string) {
    const u = await this.users.findOne({ where: { id } });
    if (!u) throw new NotFoundException("Compte introuvable.");
    // Ni l'empreinte du mot de passe, ni les compteurs techniques de securite : rien d'utile a la personne, tout utile a un attaquant.
    const { passwordHash: _a, versionJeton: _b, echecsConnexion: _c, verrouilleJusqua: _d, activationEmpreinte: _e, ...compte } = u;
    void [_a, _b, _c, _d, _e];
    const [sessions, exercices, traces, contenu] = await Promise.all([
      this.sessions.count({ where: { utilisateurId: id } }),
      this.exercices.find({ where: { auteurId: id }, select: { id: true, nom: true } }),
      this.audit.find({ where: { utilisateurId: id }, order: { le: "DESC" }, take: 1000 }),
      this.contenuEcritPar(id, u),
    ]);
    await this.tracer("droits.export_compte", { acteur, cible: `utilisateur:${id}`, cibleClubId: u.clubId ?? null });
    return {
      exporteLe: new Date().toISOString(),
      personne: "compte",
      compte,
      nombreDeSessions: sessions,
      exercicesEcrits: exercices,
      // Ce que le compte a ecrit, par endroit (jamais le contenu : il concerne le club et peut citer d'autres personnes).
      contenuEcrit: contenu,
      tracesDuJournal: traces.map((t) => ({ le: t.le, action: t.action, cible: t.cible, cibleClubId: t.cibleClubId, ip: t.ip })),
    };
  }

  /* ------------------------------- Effacement ------------------------------- */

  /** Efface (ou, en simulation, compte) tout ce qui concerne un joueur. Un joueur deja anonymise ne change plus. */
  async effacerJoueur(acteur: ActeurAudit, id: string, simulation: boolean): Promise<{ simulation: boolean; bilan: BilanEffacement }> {
    const j = await this.joueur(id);
    const [feuilles, autres] = await Promise.all([this.feuillesDe(j), this.autresDonneesJoueur(id)]);
    const textes = await this.textesLibres(j, feuilles.matchIds);
    const bilan: BilanEffacement = {
      fiche: j.nom === NOM_ANONYME && !j.prenom && !j.licence ? 0 : 1,
      blessures: autres.blessures.length,
      notesApresMatch: autres.notes.length,
      saisiesButsEtPasses: autres.saisies.length,
      lignesDeFeuillesDeMatch: feuilles.compos.length,
      // dont reconnues seulement par leur nom (pas de licence) : a verifier avant de confirmer (homonymes).
      lignesReconnuesParLeNomSeulement: feuilles.compos.length - feuilles.composParLicence,
      evenementsDeFeuillesDeMatch: feuilles.evenements.length,
      evenementsDuDirect: autres.direct.length,
      seances: autres.seances.length,
      plansDeJeu: autres.tactiques.length,
      bilansEtObservationsDApresMatch: textes.filter((t) => t.table !== "rapportsDeScouting").length,
      rapportsDeScouting: textes.filter((t) => t.table === "rapportsDeScouting").length,
    };
    if (!simulation) {
      for (const t of textes) {
        const depot =
          t.table === "bilansDApresMatch" ? this.bilansMatch : t.table === "observationsSurAdversaire" ? this.observations : this.rapports;
        await depot.update({ id: t.id } as never, t.maj as never);
      }
      for (const lot of paquets(feuilles.compos.map((c) => c.id)))
        await this.compos.update({ id: In(lot) }, { nom: NOM_ANONYME, prenom: NUL, licence: NUL });
      // Un evenement ne perd que le champ qui designe la personne : effacer un buteur ne touche pas son passeur, et inversement.
      for (const x of feuilles.evenements) {
        await this.evenements.update(
          { id: x.evenement.id },
          { ...(x.joueur ? { joueur: NOM_ANONYME, motif: NUL } : {}), ...(x.joueur2 ? { joueur2: NUL } : {}) },
        );
      }
      for (const e of autres.direct) {
        await this.direct.update(
          { id: e.id },
          {
            ...(e.joueurId === id ? { joueurId: null, joueurNom: null } : {}),
            ...(e.joueur2Id === id ? { joueur2Id: null, joueur2Nom: null } : {}),
          },
        );
      }
      for (const s of autres.seances)
        await this.seances.update({ id: s.id }, { joueursPresents: (s.joueursPresents ?? []).filter((x) => x !== id) });
      for (const t of autres.tactiques) {
        const numeros = t.numeros ? Object.fromEntries(Object.entries(t.numeros).filter(([k]) => k !== id)) : t.numeros;
        await this.tactiques.update(
          { id: t.id },
          {
            titulaires: (t.titulaires ?? []).map((x) => (x === id ? "" : x)),
            remplacants: (t.remplacants ?? []).filter((x) => x !== id),
            capitaineId: t.capitaineId === id ? null : t.capitaineId,
            numeros,
          },
        );
      }
      await this.blessures.delete({ joueurId: id });
      await this.notes.delete({ joueurId: id });
      await this.saisies.delete({ joueurId: id });
      // Liste de suppression : une nouvelle importation de la meme feuille ne ramenera pas le nom (empreintes seulement).
      // Un marqueur par club connu : le club actuel et les anciens clubs lus sur les feuilles portant sa licence.
      bilan.marqueursDeSuppression = 0;
      for (const clubId of feuilles.clubs.length ? feuilles.clubs : [j.clubId ?? null])
        bilan.marqueursDeSuppression += await this.effacements.enregistrer({
          clubId,
          licence: j.licence ?? null,
          nom: j.nom,
          prenom: j.prenom ?? null,
        });
      await this.joueurs.update({ id }, anonymisationJoueur() as never);
      await this.journal.noter("droits.effacement_joueur", {
        acteur,
        cible: `joueur:${id}`,
        cibleClubId: j.clubId ?? null,
        details: { ...bilan },
      });
    }
    return { simulation, bilan };
  }

  /** Supprime un compte (jamais un administrateur : la route de gestion des comptes garde le dernier administrateur). */
  async effacerCompte(acteur: ActeurAudit, id: string, simulation: boolean): Promise<{ simulation: boolean; bilan: BilanEffacement }> {
    const u = await this.users.findOne({ where: { id } });
    if (!u) throw new NotFoundException("Compte introuvable.");
    if (u.role === "admin")
      throw new BadRequestException(
        "Un compte administrateur se supprime depuis la gestion des comptes, qui protège le dernier administrateur.",
      );
    const [sessions, exercices] = await Promise.all([
      this.sessions.count({ where: { utilisateurId: id } }),
      this.exercices.count({ where: { auteurId: id } }),
    ]);
    const contenu = await this.contenuEcritPar(id, u);
    const bilan: BilanEffacement = {
      compte: 1,
      sessions,
      exercicesDeSignes: exercices,
      bilansDApresMatchDesignes: contenu.bilansDApresMatch.length,
      observationsDesignees: contenu.observationsSurAdversaire.length,
      notesDeJoueursDesignees: contenu.notesDeJoueurs.length,
      evenementsDuDirectDesignes: contenu.evenementsDuDirect.length,
      comptesCreesDesignes: contenu.comptesCrees,
      rapportsDeScoutingSignes: contenu.rapportsDeScoutingSignes.length,
    };
    if (!simulation) {
      // Le contenu reste au club ; la signature disparait (l'identifiant du compte, puis son nom dans les rapports de scouting).
      await this.exercices.update({ auteurId: id }, { auteurId: null, auteurNom: null });
      await this.bilansMatch.update({ auteurId: id }, { auteurId: null });
      await this.observations.update({ auteurId: id }, { auteurId: null });
      await this.notes.update({ auteurId: id }, { auteurId: null });
      await this.direct.update({ auteurId: id }, { auteurId: null });
      await this.users.update({ createdById: id }, { createdById: null });
      // Ses signalements d'erreur restent au registre, sans sa signature.
      await this.demandes.update({ signalePar: id }, { signalePar: NUL });
      for (const rid of contenu.rapportsDeScoutingSignes) await this.rapports.update({ id: rid }, { auteur: NUL });
      await this.sessions.delete({ utilisateurId: id });
      await this.users.delete({ id });
      await this.journal.noter("droits.effacement_compte", {
        acteur,
        cible: `utilisateur:${id}`,
        cibleClubId: u.clubId ?? null,
        details: { ...bilan },
      });
    }
    return { simulation, bilan };
  }
}
