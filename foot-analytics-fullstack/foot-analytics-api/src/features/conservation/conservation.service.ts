// src/features/conservation/conservation.service.ts
//
// Purge quotidienne des donnees personnelles arrivees au bout de leur duree de conservation (voir conservation.ts) :
//   - sante : blessures supprimees `santeAnnees` ans apres la fin de leur saison (jamais une blessure en cours) ; les evenements
//     « blessure » des feuilles de match de cette anciennete perdent leur nom ;
//   - matchs sortis de la periode (`joueurSaisons`, par saison, ou par date pour une feuille sans saison) : noms, prenoms, licences
//     et motifs retires des feuilles et du direct ; notes, bilans, observations, plans de jeu et invitations de ces matchs supprimes ;
//     les scores et statistiques d'equipe restent ;
//   - equipes des saisons sorties de la periode : plans de jeu, saisies de buts et passes, et listes de presents aux seances retires ;
//   - rapports de scouting plus anciens que la periode : supprimes ;
//   - fiches de joueurs sans match ni equipe sur la periode (ni blessure gardee) : anonymisees ;
//   - comptes desactives depuis `compteDesactiveMois` mois : supprimes avec leurs sessions (jamais un administrateur), leur nom
//     retire des exercices qu'ils ont ecrits.
// CONSERVATION_AUTO=false coupe la planification (tests) ; CONSERVATION_SIMULATION=true compte sans rien modifier. Chaque passage
// laisse une trace au journal d'audit, meme sans rien a purger, avec des nombres et des identifiants techniques seulement.

import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, LessThan, Repository } from "typeorm";

import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { ObservationAdversaire } from "@/features/apres-match/observation-adversaire.entity";
import { cleNom } from "@/features/acces/mineurs";
import { DemandeDroit } from "@/features/demandes-droits/demande-droit.entity";
import { IaEntrainement } from "@/features/ia/ia-entrainement.entity";
import { EffacementsService } from "@/features/effacements/effacements.service";
import { JournalAuditService } from "@/features/audit/journal-audit.service";
import { Session } from "@/features/auth/session.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { InvitationDirect } from "@/features/direct/invitation-direct.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Exercice } from "@/features/exercices/exercice.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { StatJoueurEquipe } from "@/features/joueurs/stat-joueur-equipe.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { RapportScouting } from "@/features/scouting/rapport-scouting.entity";
import { Tactique } from "@/features/tactiques/tactique.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import {
  anonymisationJoueur,
  blessureEnCours,
  blessureExpiree,
  cleFeuille,
  compteASupprimer,
  dureesConservation,
  type DureesConservation,
  matchExpire,
  NOM_ANONYME,
  saisonExpiree,
} from "./conservation";

const JOUR_MS = 86_400_000;
const PAQUET = 500;
const paquets = <T>(liste: readonly T[]): T[][] => {
  const sortie: T[][] = [];
  for (let i = 0; i < liste.length; i += PAQUET) sortie.push(liste.slice(i, i + PAQUET));
  return sortie;
};
const NUL = null as never;

export interface BilanPurge {
  simulation: boolean;
  blessuresSupprimees: number;
  lignesFeuillesAnonymisees: number;
  donneesDeMatchsSupprimees: number;
  donneesDEquipesRetirees: number;
  rapportsScoutingSupprimes: number;
  joueursAnonymises: number;
  comptesSupprimes: number;
  /** Marqueurs de la liste de suppression arrives a terme (meme duree que les feuilles de match). */
  marqueursEffacementSupprimes: number;
  /** Invitations au direct expirees depuis plus de 30 jours (leur libelle est le nom ou le role d'une personne). */
  invitationsExpireesSupprimees: number;
  /** Demandes de droits closes depuis plus de 3 ans. */
  demandesDroitsSupprimees: number;
  /** Comptes administrateur sans activite depuis plus de 12 mois : a revoir (jamais supprimes automatiquement). */
  adminsInactifs: number;
  /** Entrainements IA de plus de 90 jours dont les listes nominatives (joueurs mal lus, pires feuilles) ont ete videes. */
  resultatsIaAllegesDesNoms: number;
}

interface Periode {
  anneeCourante: number;
  anneeDeSaison: Map<string, number>;
  /** Debut de la plus ancienne saison gardee (1er juillet). */
  debut: Date;
}

@Injectable()
export class ConservationService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(ConservationService.name);
  private premier?: NodeJS.Timeout;
  private quotidien?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Blessure) private blessures: Repository<Blessure>,
    @InjectRepository(Saison) private saisons: Repository<Saison>,
    @InjectRepository(Match) private matchs: Repository<Match>,
    @InjectRepository(Equipe) private equipes: Repository<Equipe>,
    @InjectRepository(Composition) private compos: Repository<Composition>,
    @InjectRepository(EvenementMatch) private evenements: Repository<EvenementMatch>,
    @InjectRepository(EvenementDirect) private direct: Repository<EvenementDirect>,
    @InjectRepository(NoteJoueurMatch) private notes: Repository<NoteJoueurMatch>,
    @InjectRepository(BilanMatch) private bilans: Repository<BilanMatch>,
    @InjectRepository(ObservationAdversaire) private observations: Repository<ObservationAdversaire>,
    @InjectRepository(InvitationDirect) private invitations: Repository<InvitationDirect>,
    @InjectRepository(Tactique) private tactiques: Repository<Tactique>,
    @InjectRepository(StatJoueurEquipe) private saisies: Repository<StatJoueurEquipe>,
    @InjectRepository(Entrainement) private seances: Repository<Entrainement>,
    @InjectRepository(RapportScouting) private scouting: Repository<RapportScouting>,
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    @InjectRepository(Utilisateur) private users: Repository<Utilisateur>,
    @InjectRepository(Session) private sessions: Repository<Session>,
    @InjectRepository(Exercice) private exercices: Repository<Exercice>,
    private journal: JournalAuditService,
    private effacements: EffacementsService,
    @InjectRepository(DemandeDroit) private demandes: Repository<DemandeDroit>,
    @InjectRepository(IaEntrainement) private entrainementsIa: Repository<IaEntrainement>,
  ) {}

  onApplicationBootstrap() {
    if (process.env.CONSERVATION_AUTO === "false") return;
    const lancer = () => {
      this.purger().catch((e) => this.log.error(`Purge de conservation : ${(e as Error).message}`));
    };
    this.premier = setTimeout(lancer, 5 * 60_000);
    this.premier.unref();
    this.quotidien = setInterval(lancer, JOUR_MS);
    this.quotidien.unref();
  }

  onModuleDestroy() {
    if (this.premier) clearTimeout(this.premier);
    if (this.quotidien) clearInterval(this.quotidien);
  }

  async purger(
    maintenant = new Date(),
    durees: DureesConservation = dureesConservation(),
    simulation = process.env.CONSERVATION_SIMULATION === "true",
  ): Promise<BilanPurge> {
    const periode = await this.periode(maintenant, durees);
    const blessuresSupprimees = await this.purgerSante(maintenant, durees, periode, simulation);
    const matchs = await this.purgerMatchsAnciens(durees, periode, simulation);
    const equipes = await this.purgerEquipesAnciennes(durees, periode, simulation);
    const rapportsScoutingSupprimes = await this.purgerScouting(periode, simulation);
    const joueursAnonymises = await this.anonymiserJoueurs(maintenant, durees, periode, simulation);
    const comptes = await this.supprimerComptes(maintenant, durees, simulation);
    const marqueursEffacementSupprimes = await this.purgerMarqueurs(maintenant, durees, simulation);
    const invitationsExpireesSupprimees = await this.purgerInvitationsExpirees(maintenant, simulation);
    const demandesDroitsSupprimees = await this.purgerDemandesDroits(maintenant, simulation);
    const adminsInactifs = await this.compterAdminsInactifs(maintenant);
    const resultatsIaAllegesDesNoms = await this.alegerResultatsIa(maintenant, simulation);
    const bilan: BilanPurge = {
      simulation,
      blessuresSupprimees,
      lignesFeuillesAnonymisees: matchs.lignes,
      donneesDeMatchsSupprimees: matchs.supprimees,
      donneesDEquipesRetirees: equipes,
      rapportsScoutingSupprimes,
      joueursAnonymises,
      comptesSupprimes: comptes.length,
      marqueursEffacementSupprimes,
      invitationsExpireesSupprimees,
      demandesDroitsSupprimees,
      adminsInactifs,
      resultatsIaAllegesDesNoms,
    };
    this.log.log(
      `Purge de conservation${simulation ? " (simulation)" : ""} : ${bilan.blessuresSupprimees} blessure(s), ` +
        `${bilan.lignesFeuillesAnonymisees} ligne(s) de feuilles, ${bilan.donneesDeMatchsSupprimees + bilan.donneesDEquipesRetirees} ` +
        `autre(s) donnee(s), ${bilan.rapportsScoutingSupprimes} rapport(s), ${bilan.joueursAnonymises} joueur(s), ${bilan.comptesSupprimes} compte(s)`,
    );
    await this.journal.noter("conservation.purge", { details: { ...bilan, durees } }, maintenant);
    if (!simulation) {
      for (const id of comptes)
        await this.journal.noter("compte.suppression", { cible: `utilisateur:${id}`, details: { motif: "conservation" } }, maintenant);
    }
    return bilan;
  }

  /** Les marqueurs d'effacement sont gardes aussi longtemps que les feuilles de match qu'ils protegent (`joueurSaisons` ans). */
  private async purgerMarqueurs(maintenant: Date, d: DureesConservation, simulation: boolean): Promise<number> {
    const avant = new Date(
      Date.UTC(maintenant.getUTCFullYear() - d.joueurSaisons, maintenant.getUTCMonth(), maintenant.getUTCDate()),
    ).toISOString();
    return simulation ? this.effacements.compterAvant(avant) : this.effacements.purger(avant);
  }

  private async periode(maintenant: Date, d: DureesConservation): Promise<Periode> {
    const saisons = await this.saisons.find({ select: { id: true, actif: true, anneeDebut: true } });
    const courante = saisons.find((s) => s.actif) ?? [...saisons].sort((a, b) => b.anneeDebut - a.anneeDebut)[0];
    const anneeCourante =
      courante?.anneeDebut ?? (maintenant.getUTCMonth() >= 6 ? maintenant.getUTCFullYear() : maintenant.getUTCFullYear() - 1);
    return {
      anneeCourante,
      anneeDeSaison: new Map(saisons.map((s) => [s.id, s.anneeDebut])),
      debut: new Date(Date.UTC(anneeCourante - d.joueurSaisons + 1, 6, 1)),
    };
  }

  /** Les matchs, separes entre ceux sortis de la periode et les autres (gardes, dont ceux sans saison ni date lisible). */
  private async matchsParPeriode(d: DureesConservation, p: Periode) {
    const tous = await this.matchs.find({ select: { id: true, saisonId: true, date: true, clubDom: true, clubExt: true } });
    const anciens = tous.filter((m) => matchExpire(m, p.anneeDeSaison, p.anneeCourante, d.joueurSaisons));
    const vieux = new Set(anciens.map((m) => m.id));
    return { anciens, recents: tous.filter((m) => !vieux.has(m.id)), tous };
  }

  private async purgerSante(maintenant: Date, d: DureesConservation, p: Periode, simulation: boolean): Promise<number> {
    const toutes = await this.blessures.find({ select: { id: true, dateDebut: true, createdAt: true, statut: true, retourEstime: true } });
    const expirees = toutes
      .filter(
        (b) =>
          !blessureEnCours(b.statut, b.retourEstime, maintenant) && blessureExpiree(b.dateDebut, b.createdAt, maintenant, d.santeAnnees),
      )
      .map((b) => b.id);
    // Les blessures notees sur les feuilles de match suivent la meme duree : leur joueur et leur motif sont retires.
    const { tous } = await this.matchsParPeriode(d, p);
    const matchsSante = tous.filter((m) => blessureExpiree(m.date ?? null, new Date(), maintenant, d.santeAnnees)).map((m) => m.id);
    if (!simulation) {
      for (const lot of paquets(expirees)) await this.blessures.delete({ id: In(lot) });
      for (const lot of paquets(matchsSante)) {
        await this.evenements.update({ matchId: In(lot), type: "blessure" }, { joueur: NOM_ANONYME, joueur2: NUL, motif: NUL });
      }
    }
    return expirees.length;
  }

  private async purgerMatchsAnciens(
    d: DureesConservation,
    p: Periode,
    simulation: boolean,
  ): Promise<{ lignes: number; supprimees: number }> {
    const { anciens } = await this.matchsParPeriode(d, p);
    let lignes = 0;
    let supprimees = 0;
    for (const lot of paquets(anciens.map((m) => m.id))) {
      const compos = await this.compos.find({ where: { matchId: In(lot) }, select: { id: true, nom: true, prenom: true, licence: true } });
      const aCompos = compos.filter((c) => c.nom !== NOM_ANONYME || c.prenom || c.licence).map((c) => c.id);
      const evts = await this.evenements.find({
        where: { matchId: In(lot) },
        select: { id: true, joueur: true, joueur2: true, motif: true },
      });
      const aEvts = evts.filter((e) => e.joueur !== NOM_ANONYME || e.joueur2 || e.motif).map((e) => e.id);
      const directs = await this.direct.find({
        where: { matchId: In(lot) },
        select: { id: true, joueurNom: true, joueur2Nom: true, joueurId: true, joueur2Id: true },
      });
      // Les noms ET les identifiants de joueur : un identifiant reste une donnee personnelle tant que la fiche existe.
      const aDirects = directs.filter((e) => e.joueurNom || e.joueur2Nom || e.joueurId || e.joueur2Id).map((e) => e.id);
      lignes += aCompos.length + aEvts.length + aDirects.length;
      const parMatch = { matchId: In(lot) };
      supprimees +=
        (await this.notes.count({ where: parMatch })) +
        (await this.bilans.count({ where: parMatch })) +
        (await this.observations.count({ where: parMatch })) +
        (await this.invitations.count({ where: parMatch })) +
        (await this.tactiques.count({ where: parMatch }));
      if (simulation) continue;
      for (const ids of paquets(aCompos)) await this.compos.update({ id: In(ids) }, { nom: NOM_ANONYME, prenom: NUL, licence: NUL });
      for (const ids of paquets(aEvts)) await this.evenements.update({ id: In(ids) }, { joueur: NOM_ANONYME, joueur2: NUL, motif: NUL });
      for (const ids of paquets(aDirects))
        await this.direct.update({ id: In(ids) }, { joueurNom: null, joueur2Nom: null, joueurId: null, joueur2Id: null });
      for (const repo of [this.notes, this.bilans, this.observations, this.invitations, this.tactiques] as Repository<{
        matchId: string;
      }>[]) {
        await repo.delete(parMatch as never);
      }
    }
    return { lignes, supprimees };
  }

  private async purgerEquipesAnciennes(d: DureesConservation, p: Periode, simulation: boolean): Promise<number> {
    const toutes = await this.equipes.find({ select: { id: true, saisonId: true } });
    const anciennes = toutes
      .filter((e) => {
        const annee = p.anneeDeSaison.get(e.saisonId);
        return annee !== undefined && saisonExpiree(annee, p.anneeCourante, d.joueurSaisons);
      })
      .map((e) => e.id);
    let retirees = 0;
    for (const lot of paquets(anciennes)) {
      const parEquipe = { equipeId: In(lot) };
      const presences = (await this.seances.find({ where: parEquipe, select: { id: true, joueursPresents: true } })).filter(
        (s) => s.joueursPresents?.length,
      );
      retirees += (await this.tactiques.count({ where: parEquipe })) + (await this.saisies.count({ where: parEquipe })) + presences.length;
      if (simulation) continue;
      await this.tactiques.delete(parEquipe);
      await this.saisies.delete(parEquipe);
      for (const ids of paquets(presences.map((s) => s.id))) await this.seances.update({ id: In(ids) }, { joueursPresents: NUL });
    }
    return retirees;
  }

  private async purgerScouting(p: Periode, simulation: boolean): Promise<number> {
    const anciens = await this.scouting.find({ where: { createdAt: LessThan(p.debut) }, select: { id: true } });
    if (!simulation) for (const lot of paquets(anciens.map((r) => r.id))) await this.scouting.delete({ id: In(lot) });
    return anciens.length;
  }

  private async anonymiserJoueurs(maintenant: Date, d: DureesConservation, p: Periode, simulation: boolean): Promise<number> {
    // Ce qui prouve qu'un joueur est encore actif : une ligne de feuille d'un match garde (licence, ou club + nom), une equipe
    // d'une saison gardee, une blessure gardee, ou une fiche creee il y a moins d'un an (feuilles historiques importees).
    const { recents } = await this.matchsParPeriode(d, p);
    const licences = new Set<string>();
    const cles = new Set<string>();
    const clubDe = new Map(recents.map((m) => [m.id, m]));
    for (const lot of paquets(recents.map((m) => m.id))) {
      for (const c of await this.compos.find({
        where: { matchId: In(lot) },
        select: { matchId: true, cote: true, nom: true, prenom: true, licence: true },
      })) {
        if (c.nom === NOM_ANONYME) continue;
        if (c.licence) licences.add(c.licence);
        const m = clubDe.get(c.matchId);
        cles.add(cleFeuille(c.cote === "dom" ? m?.clubDom : m?.clubExt, c.nom, c.prenom));
      }
    }
    const equipesGardees = new Set(
      (await this.equipes.find({ select: { id: true, saisonId: true } }))
        .filter((e) => {
          const annee = p.anneeDeSaison.get(e.saisonId);
          return annee === undefined || !saisonExpiree(annee, p.anneeCourante, d.joueurSaisons);
        })
        .map((e) => e.id),
    );
    const blesses = new Set((await this.blessures.find({ select: { joueurId: true } })).map((b) => b.joueurId));
    const unAn = new Date(maintenant.getTime() - 365 * JOUR_MS);
    const fiches = await this.joueurs.find({
      select: { id: true, nom: true, prenom: true, licence: true, clubId: true, equipesAttachees: true, createdAt: true },
    });
    const inactifs = fiches.filter((j) => {
      if (j.nom === NOM_ANONYME && !j.prenom && !j.licence) return false;
      if (new Date(j.createdAt).getTime() >= unAn.getTime()) return false;
      if (blesses.has(j.id)) return false;
      if (j.licence && licences.has(j.licence)) return false;
      if (cles.has(cleFeuille(j.clubId, j.nom, j.prenom))) return false;
      if ((j.equipesAttachees ?? []).some((e) => equipesGardees.has(e))) return false;
      return true;
    });
    if (!simulation) {
      for (const lot of paquets(inactifs.map((j) => j.id))) {
        await this.joueurs.update({ id: In(lot) }, anonymisationJoueur() as never);
        await this.notes.delete({ joueurId: In(lot) });
        await this.saisies.delete({ joueurId: In(lot) });
      }
    }
    return inactifs.length;
  }

  /** Invitations au direct expirees depuis 30 jours : le lien ne sert plus, le libelle (nom ou role de la personne) non plus. */
  private async purgerInvitationsExpirees(maintenant: Date, simulation: boolean): Promise<number> {
    const avant = new Date(maintenant.getTime() - 30 * JOUR_MS).toISOString();
    const lignes = await this.invitations.find({ where: { expireLe: LessThan(avant) }, select: { id: true } });
    if (!simulation) for (const lot of paquets(lignes.map((i) => i.id))) await this.invitations.delete({ id: In(lot) });
    return lignes.length;
  }

  /** Les demandes de droits closes depuis plus de 3 ans (preuve du respect des delais) : reference, type et dates, sans nom. */
  private async purgerDemandesDroits(maintenant: Date, simulation: boolean): Promise<number> {
    const avant = new Date(Date.UTC(maintenant.getUTCFullYear() - 3, maintenant.getUTCMonth(), maintenant.getUTCDate())).toISOString();
    const lignes = await this.demandes.find({ where: { traiteeLe: LessThan(avant) }, select: { id: true } });
    if (!simulation) for (const lot of paquets(lignes.map((d) => d.id))) await this.demandes.delete({ id: In(lot) });
    return lignes.length;
  }

  /**
   * Un entrainement IA garde, avec ses mesures, deux listes nominatives : les feuilles les moins bien predites (noms des joueurs
   * manques ou predits a tort) et les joueurs les plus difficiles a lire. Utiles pour comprendre un modele recent ; au-dela de 90
   * jours, seules les mesures restent.
   */
  private async alegerResultatsIa(maintenant: Date, simulation: boolean): Promise<number> {
    const avant = new Date(maintenant.getTime() - 90 * JOUR_MS).toISOString();
    const runs = await this.entrainementsIa.find({ where: { creeLe: LessThan(avant) }, select: { id: true, resultat: true } });
    const aAleger = runs.filter((r) => (r.resultat?.pires?.length ?? 0) > 0 || (r.resultat?.difficiles?.length ?? 0) > 0);
    if (!simulation)
      for (const r of aAleger) await this.entrainementsIa.update({ id: r.id }, { resultat: { ...r.resultat!, pires: [], difficiles: [] } });
    return aAleger.length;
  }

  /** Revue des administrateurs : combien n'ont pas servi depuis un an. Jamais supprimes seuls (le dernier garde l'acces) : la trace de la purge le dit. */
  private async compterAdminsInactifs(maintenant: Date): Promise<number> {
    const avant = new Date(Date.UTC(maintenant.getUTCFullYear() - 1, maintenant.getUTCMonth(), maintenant.getUTCDate())).toISOString();
    const admins = await this.users.find({ where: { role: "admin" }, select: { id: true, derniereActivite: true } });
    return admins.filter((u) => !u.derniereActivite || u.derniereActivite < avant).length;
  }

  /** Les comptes a supprimer ; supprimes hors simulation, avec leurs sessions, et leur nom retire de leurs exercices. */
  private async supprimerComptes(maintenant: Date, d: DureesConservation, simulation: boolean): Promise<string[]> {
    const comptes = await this.users.find({ select: { id: true, role: true, desactiveLe: true, nom: true, prenom: true, clubId: true } });
    const concernes = comptes.filter((u) => compteASupprimer(u, maintenant, d.compteDesactiveMois));
    const aSupprimer = concernes.map((u) => u.id);
    if (!simulation) {
      // Un rapport de scouting signe du nom du compte, dans le club du compte : la signature (texte libre) disparait.
      for (const u of concernes.filter((x) => x.clubId)) {
        const formes = new Set([cleNom(`${u.prenom} ${u.nom}`), cleNom(`${u.nom} ${u.prenom}`)]);
        for (const r of await this.scouting.find({ where: { clubId: u.clubId }, select: { id: true, auteur: true } }))
          if (r.auteur && formes.has(cleNom(r.auteur))) await this.scouting.update({ id: r.id }, { auteur: NUL });
      }
      for (const lot of paquets(aSupprimer)) {
        await this.exercices.update({ auteurId: In(lot) }, { auteurId: null, auteurNom: null });
        // Meme regle que l'effacement d'un compte (droits) : le contenu reste au club, la signature disparait.
        for (const repo of [this.bilans, this.observations, this.notes, this.direct] as Repository<{ auteurId: string | null }>[])
          await repo.update({ auteurId: In(lot) } as never, { auteurId: null } as never);
        await this.users.update({ createdById: In(lot) }, { createdById: NUL });
        await this.demandes.update({ signalePar: In(lot) }, { signalePar: NUL });
        await this.sessions.delete({ utilisateurId: In(lot) });
        await this.users.delete({ id: In(lot) });
      }
    }
    return aSupprimer;
  }
}
