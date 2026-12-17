// src/features/acces/mineurs.service.ts
//
// Qui sont les joueurs de moins de 15 ans a proteger (voir mineurs.ts) : les fiches dont la date de naissance le dit, et les joueurs
// alignes dans une equipe de jeunes qui peut encore compter des moins de 15 ans aujourd'hui (les feuilles de match n'ont pas de
// date de naissance). Recalcule au plus toutes les 5 minutes, et apres toute ecriture sur les joueurs, equipes, matchs ou imports
// (VisibiliteInterceptor) : une reponse ordinaire de l'API ne refait pas ces requetes.

import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Not, Repository } from "typeorm";

import { Equipe } from "@/features/equipes/equipe.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";

import { AGE_PROTEGE, ageAu, equipeProtegee, indexerNom, type InstantaneMineurs, type NomProtege } from "./mineurs";

const DUREE_CACHE_MS = 5 * 60 * 1000;
/** Taille des listes passees a IN (...) : sous les limites de parametres de SQLite et de Postgres. */
const PAQUET = 500;

const paquets = <T>(liste: readonly T[]): T[][] => {
  const sortie: T[][] = [];
  for (let i = 0; i < liste.length; i += PAQUET) sortie.push(liste.slice(i, i + PAQUET));
  return sortie;
};

@Injectable()
export class MineursService {
  private cache: { valeur: InstantaneMineurs; calculeLe: number } | null = null;
  private enCours: Promise<InstantaneMineurs> | null = null;
  private generation = 0;

  constructor(
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    @InjectRepository(Equipe) private equipes: Repository<Equipe>,
    @InjectRepository(Match) private matchs: Repository<Match>,
    @InjectRepository(Composition) private compos: Repository<Composition>,
    @InjectRepository(Saison) private saisons: Repository<Saison>,
  ) {}

  /** L'instantane courant (calcule au besoin ; des appels simultanes partagent le meme calcul). */
  async instantane(maintenant = Date.now()): Promise<InstantaneMineurs> {
    if (this.cache && maintenant - this.cache.calculeLe < DUREE_CACHE_MS) return this.cache.valeur;
    const generation = this.generation;
    this.enCours ??= this.calculer(new Date(maintenant)).finally(() => (this.enCours = null));
    const valeur = await this.enCours;
    // Un oubli survenu pendant le calcul : ce resultat est peut-etre deja perime, on ne le garde pas.
    if (generation === this.generation) this.cache = { valeur, calculeLe: maintenant };
    return valeur;
  }

  /** Apres une ecriture qui peut changer qui est protege. */
  oublier(): void {
    this.cache = null;
    this.generation++;
  }

  private async calculer(maintenant: Date): Promise<InstantaneMineurs> {
    const ids = new Set<string>();
    const licences = new Set<string>();
    const noms = new Map<string, NomProtege>();

    // 1) Les fiches dont la date de naissance dit moins de 15 ans.
    const datees = await this.joueurs.find({
      where: { dateNaissance: Not(IsNull()) },
      select: { id: true, licence: true, dateNaissance: true, nom: true, prenom: true, clubId: true },
    });
    for (const j of datees) {
      const age = ageAu(j.dateNaissance, maintenant);
      if (age === null || age >= AGE_PROTEGE) continue;
      ids.add(j.id);
      if (j.licence) licences.add(j.licence);
      indexerNom(noms, j.nom, j.prenom, j.clubId);
    }

    // 2) Les equipes de jeunes qui peuvent encore compter des moins de 15 ans (categorie vieillie des saisons ecoulees).
    const saisons = await this.saisons.find({ select: { id: true, actif: true, anneeDebut: true } });
    const annee = new Map(saisons.map((s) => [s.id, s.anneeDebut]));
    const courante = saisons.find((s) => s.actif) ?? [...saisons].sort((a, b) => b.anneeDebut - a.anneeDebut)[0];
    const anneeCourante = courante?.anneeDebut ?? maintenant.getUTCFullYear();
    const toutes = await this.equipes.find({ select: { id: true, categorie: true, saisonId: true } });
    const equipes = new Set(toutes.filter((e) => equipeProtegee(e.categorie, annee.get(e.saisonId), anneeCourante)).map((e) => e.id));

    // 3) Les joueurs alignes dans ces equipes : licence et nom (les evenements des feuilles nomment les joueurs en texte libre).
    if (equipes.size > 0) {
      const cotes = new Map<string, { dom: string | null; ext: string | null }>();
      for (const lot of paquets([...equipes])) {
        const matchs = await this.matchs.find({
          where: [{ equipeDomId: In(lot) }, { equipeExtId: In(lot) }],
          select: { id: true, equipeDomId: true, equipeExtId: true, clubDom: true, clubExt: true },
        });
        for (const m of matchs) {
          cotes.set(m.id, {
            dom: equipes.has(m.equipeDomId ?? "") ? m.clubDom : null,
            ext: equipes.has(m.equipeExtId ?? "") ? m.clubExt : null,
          });
        }
      }
      for (const lot of paquets([...cotes.keys()])) {
        const lignes = await this.compos.find({
          where: { matchId: In(lot) },
          select: { matchId: true, cote: true, licence: true, nom: true, prenom: true },
        });
        for (const c of lignes) {
          const club = cotes.get(c.matchId)?.[c.cote];
          if (club === undefined || club === null) continue;
          if (c.licence) licences.add(c.licence);
          indexerNom(noms, c.nom, c.prenom, club);
        }
      }
      for (const lot of paquets([...licences])) {
        for (const j of await this.joueurs.find({ where: { licence: In(lot) }, select: { id: true } })) ids.add(j.id);
      }
    }
    return { ids, licences, equipes, noms };
  }
}
