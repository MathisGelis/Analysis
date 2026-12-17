// src/features/conservation/conservation.service.ts
//
// Purge quotidienne des donnees personnelles arrivees au bout de leur duree de conservation (voir conservation.ts) :
//   - blessures : supprimees `santeAnnees` ans apres la fin de leur saison ;
//   - feuilles de match des saisons sorties de la periode (`joueurSaisons`) : noms, prenoms et licences des joueurs retires
//     (compositions, evenements des feuilles et du direct) ; les scores et statistiques d'equipe restent ;
//   - fiches de joueurs sans match ni equipe depuis `joueurSaisons` saisons : anonymisees (nom « Anonyme », identite, morphologie,
//     commentaire et fatigue effaces) ;
//   - comptes desactives depuis `compteDesactiveMois` mois : supprimes avec leurs sessions (jamais un administrateur).
// CONSERVATION_AUTO=false coupe la planification (tests) ; CONSERVATION_SIMULATION=true compte sans rien modifier. Chaque passage
// laisse une trace au journal d'audit, avec des nombres seulement.

import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";

import { JournalAuditService } from "@/features/audit/journal-audit.service";
import { Session } from "@/features/auth/session.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import {
  blessureExpiree,
  cleFeuille,
  compteASupprimer,
  dureesConservation,
  type DureesConservation,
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

export interface BilanPurge {
  simulation: boolean;
  blessuresSupprimees: number;
  lignesFeuillesAnonymisees: number;
  joueursAnonymises: number;
  comptesSupprimes: number;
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
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    @InjectRepository(Utilisateur) private users: Repository<Utilisateur>,
    @InjectRepository(Session) private sessions: Repository<Session>,
    private journal: JournalAuditService,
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
    const bilan: BilanPurge = {
      simulation,
      blessuresSupprimees: await this.purgerBlessures(maintenant, durees, simulation),
      ...(await this.anonymiserJoueurs(maintenant, durees, simulation)),
      comptesSupprimes: await this.supprimerComptes(maintenant, durees, simulation),
    };
    const total = bilan.blessuresSupprimees + bilan.lignesFeuillesAnonymisees + bilan.joueursAnonymises + bilan.comptesSupprimes;
    if (total > 0) {
      this.log.log(
        `Purge de conservation${simulation ? " (simulation)" : ""} : ${bilan.blessuresSupprimees} blessure(s), ` +
          `${bilan.lignesFeuillesAnonymisees} ligne(s) de feuilles, ${bilan.joueursAnonymises} joueur(s), ${bilan.comptesSupprimes} compte(s)`,
      );
      await this.journal.noter("conservation.purge", { details: { ...bilan, durees } }, maintenant);
    }
    return bilan;
  }

  private async purgerBlessures(maintenant: Date, d: DureesConservation, simulation: boolean): Promise<number> {
    const toutes = await this.blessures.find({ select: { id: true, dateDebut: true, createdAt: true } });
    const expirees = toutes.filter((b) => blessureExpiree(b.dateDebut, b.createdAt, maintenant, d.santeAnnees)).map((b) => b.id);
    if (!simulation) for (const lot of paquets(expirees)) await this.blessures.delete({ id: In(lot) });
    return expirees.length;
  }

  private async anonymiserJoueurs(
    maintenant: Date,
    d: DureesConservation,
    simulation: boolean,
  ): Promise<{ lignesFeuillesAnonymisees: number; joueursAnonymises: number }> {
    const saisons = await this.saisons.find({ select: { id: true, actif: true, anneeDebut: true } });
    const courante = saisons.find((s) => s.actif) ?? [...saisons].sort((a, b) => b.anneeDebut - a.anneeDebut)[0];
    const anneeCourante = courante?.anneeDebut ?? maintenant.getUTCFullYear();
    const anciennes = new Set(saisons.filter((s) => saisonExpiree(s.anneeDebut, anneeCourante, d.joueurSaisons)).map((s) => s.id));
    const recentes = saisons.filter((s) => !anciennes.has(s.id)).map((s) => s.id);

    // 1) Les feuilles des saisons anciennes : plus de nom ni de licence.
    let lignes = 0;
    const matchsAnciens = anciennes.size
      ? (await this.matchs.find({ where: { saisonId: In([...anciennes]) }, select: { id: true } })).map((m) => m.id)
      : [];
    for (const lot of paquets(matchsAnciens)) {
      const compos = await this.compos.find({ where: { matchId: In(lot) }, select: { id: true, nom: true, prenom: true, licence: true } });
      const aCompos = compos.filter((c) => c.nom !== NOM_ANONYME || c.prenom || c.licence).map((c) => c.id);
      const evts = await this.evenements.find({ where: { matchId: In(lot) }, select: { id: true, joueur: true, joueur2: true } });
      const aEvts = evts.filter((e) => e.joueur !== NOM_ANONYME || e.joueur2).map((e) => e.id);
      const directs = await this.direct.find({ where: { matchId: In(lot) }, select: { id: true, joueurNom: true, joueur2Nom: true } });
      const aDirects = directs.filter((e) => e.joueurNom || e.joueur2Nom).map((e) => e.id);
      lignes += aCompos.length + aEvts.length + aDirects.length;
      if (simulation) continue;
      for (const ids of paquets(aCompos))
        await this.compos.update({ id: In(ids) }, { nom: NOM_ANONYME, prenom: null as never, licence: null as never });
      for (const ids of paquets(aEvts)) await this.evenements.update({ id: In(ids) }, { joueur: NOM_ANONYME, joueur2: null as never });
      for (const ids of paquets(aDirects)) await this.direct.update({ id: In(ids) }, { joueurNom: null, joueur2Nom: null });
    }

    // 2) Les fiches sans match ni equipe sur la periode, et creees avant elle.
    const licences = new Set<string>();
    const cles = new Set<string>();
    const matchsRecents = recentes.length
      ? await this.matchs.find({ where: { saisonId: In(recentes) }, select: { id: true, clubDom: true, clubExt: true } })
      : [];
    const clubDe = new Map(matchsRecents.map((m) => [m.id, m]));
    for (const lot of paquets(matchsRecents.map((m) => m.id))) {
      for (const c of await this.compos.find({
        where: { matchId: In(lot) },
        select: { matchId: true, cote: true, nom: true, prenom: true, licence: true },
      })) {
        if (c.licence) licences.add(c.licence);
        const m = clubDe.get(c.matchId);
        cles.add(cleFeuille(c.cote === "dom" ? m?.clubDom : m?.clubExt, c.nom, c.prenom));
      }
    }
    const equipesRecentes = new Set(
      recentes.length ? (await this.equipes.find({ where: { saisonId: In(recentes) }, select: { id: true } })).map((e) => e.id) : [],
    );
    const limiteCreation = new Date(Date.UTC(anneeCourante - d.joueurSaisons + 1, 6, 1));
    const fiches = await this.joueurs.find({
      select: { id: true, nom: true, prenom: true, licence: true, clubId: true, equipesAttachees: true, createdAt: true },
    });
    const inactifs = fiches.filter((j) => {
      if (j.nom === NOM_ANONYME && !j.prenom && !j.licence) return false;
      if (new Date(j.createdAt).getTime() >= limiteCreation.getTime()) return false;
      if (j.licence && licences.has(j.licence)) return false;
      if (cles.has(cleFeuille(j.clubId, j.nom, j.prenom))) return false;
      if ((j.equipesAttachees ?? []).some((e) => equipesRecentes.has(e))) return false;
      return true;
    });
    if (!simulation) {
      for (const lot of paquets(inactifs.map((j) => j.id))) {
        await this.joueurs.update(
          { id: In(lot) },
          {
            nom: NOM_ANONYME,
            prenom: null as never,
            licence: null as never,
            dateNaissance: null as never,
            commentaire: null as never,
            tailleCm: null as never,
            poidsKg: null as never,
            piedFort: null as never,
            numeroFavori: null as never,
            scoreFatigue: null as never,
            fatigueEntree: null as never,
            fatigueDetail: null as never,
            acwr: null as never,
            chargeAcute7j: null as never,
            chargeChronic28j: null as never,
          },
        );
      }
    }
    return { lignesFeuillesAnonymisees: lignes, joueursAnonymises: inactifs.length };
  }

  private async supprimerComptes(maintenant: Date, d: DureesConservation, simulation: boolean): Promise<number> {
    const desactives = await this.users.find({ select: { id: true, role: true, desactiveLe: true } });
    const aSupprimer = desactives.filter((u) => compteASupprimer(u, maintenant, d.compteDesactiveMois)).map((u) => u.id);
    if (!simulation) {
      for (const lot of paquets(aSupprimer)) {
        await this.sessions.delete({ utilisateurId: In(lot) });
        await this.users.delete({ id: In(lot) });
      }
    }
    return aSupprimer.length;
  }
}
