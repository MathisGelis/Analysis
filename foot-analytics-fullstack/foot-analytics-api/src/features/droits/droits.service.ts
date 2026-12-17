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
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { Session } from "@/features/auth/session.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { anonymisationJoueur, cleFeuille, NOM_ANONYME } from "@/features/conservation/conservation";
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
   * Les lignes de feuilles de match (compositions) et les evenements de feuille qui designent ce joueur, dans les matchs de son club.
   * Une ligne est prise par licence ; sans licence sur la ligne, par club + nom + prenom. Une ligne dont la licence est differente de
   * celle du joueur n'est jamais prise (homonyme). Un evenement est pris par le nom ecrit dans `joueur` ou `joueur2` : `champs` dit
   * lequel designe le joueur, pour ne toucher que celui-la.
   */
  private async feuillesDe(j: Joueur): Promise<{
    compos: Composition[];
    composParLicence: number;
    evenements: { evenement: EvenementMatch; joueur: boolean; joueur2: boolean }[];
  }> {
    if (!j.clubId || j.nom === NOM_ANONYME) return { compos: [], composParLicence: 0, evenements: [] };
    const matchs = await this.matchs.find({
      where: [{ clubDom: j.clubId }, { clubExt: j.clubId }],
      select: { id: true, clubDom: true, clubExt: true },
    });
    const cote = new Map(matchs.map((m) => [m.id, m.clubDom === j.clubId ? "dom" : "ext"]));
    const cle = cleFeuille(j.clubId, j.nom, j.prenom);
    const noms = new Set([cleNom(`${j.nom} ${j.prenom ?? ""}`), cleNom(`${j.prenom ?? ""} ${j.nom}`)]);
    const compos: Composition[] = [];
    let composParLicence = 0;
    const evenements: { evenement: EvenementMatch; joueur: boolean; joueur2: boolean }[] = [];
    for (const lot of paquets([...cote.keys()])) {
      for (const c of await this.compos.find({ where: { matchId: In(lot) } })) {
        if (c.cote !== cote.get(c.matchId)) continue;
        if (j.licence && c.licence === j.licence) {
          compos.push(c);
          composParLicence++;
        } else if (!c.licence || !j.licence) {
          if (cleFeuille(j.clubId, c.nom, c.prenom) === cle) compos.push(c);
        }
      }
      for (const e of await this.evenements.find({ where: { matchId: In(lot) } })) {
        if (e.equipe !== cote.get(e.matchId)) continue;
        const joueur = noms.has(cleNom(e.joueur));
        const joueur2 = !!e.joueur2 && noms.has(cleNom(e.joueur2));
        if (joueur || joueur2) evenements.push({ evenement: e, joueur, joueur2 });
      }
    }
    return { compos, composParLicence, evenements };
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

  /* -------------------------------- Export -------------------------------- */

  async exporterJoueur(acteur: ActeurAudit, id: string) {
    const j = await this.joueur(id);
    const [feuilles, autres] = await Promise.all([this.feuillesDe(j), this.autresDonneesJoueur(id)]);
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
    const { passwordHash: _a, versionJeton: _b, echecsConnexion: _c, verrouilleJusqua: _d, ...compte } = u;
    void [_a, _b, _c, _d];
    const [sessions, exercices, traces] = await Promise.all([
      this.sessions.count({ where: { utilisateurId: id } }),
      this.exercices.find({ where: { auteurId: id }, select: { id: true, nom: true } }),
      this.audit.find({ where: { utilisateurId: id }, order: { le: "DESC" }, take: 1000 }),
    ]);
    await this.tracer("droits.export_compte", { acteur, cible: `utilisateur:${id}`, cibleClubId: u.clubId ?? null });
    return {
      exporteLe: new Date().toISOString(),
      personne: "compte",
      compte,
      nombreDeSessions: sessions,
      exercicesEcrits: exercices,
      tracesDuJournal: traces.map((t) => ({ le: t.le, action: t.action, cible: t.cible, cibleClubId: t.cibleClubId, ip: t.ip })),
    };
  }

  /* ------------------------------- Effacement ------------------------------- */

  /** Efface (ou, en simulation, compte) tout ce qui concerne un joueur. Un joueur deja anonymise ne change plus. */
  async effacerJoueur(acteur: ActeurAudit, id: string, simulation: boolean): Promise<{ simulation: boolean; bilan: BilanEffacement }> {
    const j = await this.joueur(id);
    const [feuilles, autres] = await Promise.all([this.feuillesDe(j), this.autresDonneesJoueur(id)]);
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
    };
    if (!simulation) {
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
      bilan.marqueursDeSuppression = await this.effacements.enregistrer({
        clubId: j.clubId ?? null,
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
    const bilan: BilanEffacement = { compte: 1, sessions, exercicesDeSignes: exercices };
    if (!simulation) {
      await this.exercices.update({ auteurId: id }, { auteurId: null, auteurNom: null });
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
