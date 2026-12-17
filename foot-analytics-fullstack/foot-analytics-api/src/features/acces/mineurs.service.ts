// src/features/acces/mineurs.service.ts
//
// Qui sont les joueurs de moins de 15 ans a proteger (voir mineurs.ts) : les fiches dont la date de naissance le dit, et les joueurs
// alignes cette saison dans une equipe U15 ou plus jeune (les feuilles de match n'ont pas de date de naissance). Recalcule au plus
// toutes les 5 minutes : une reponse de l'API ne refait pas ces requetes.

import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Not, Repository } from "typeorm";

import { Equipe } from "@/features/equipes/equipe.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";

import { AGE_PROTEGE, ageAu, categorieProtegee, type InstantaneMineurs } from "./mineurs";

const DUREE_CACHE_MS = 5 * 60 * 1000;

@Injectable()
export class MineursService {
  private cache: { valeur: InstantaneMineurs; calculeLe: number } | null = null;
  private enCours: Promise<InstantaneMineurs> | null = null;

  constructor(
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    @InjectRepository(Equipe) private equipes: Repository<Equipe>,
    @InjectRepository(Match) private matchs: Repository<Match>,
    @InjectRepository(Composition) private compos: Repository<Composition>,
    @InjectRepository(Saison) private saisons: Repository<Saison>,
  ) {}

  /** L'instantane courant (calcule au besoin). */
  async instantane(maintenant = Date.now()): Promise<InstantaneMineurs> {
    if (this.cache && maintenant - this.cache.calculeLe < DUREE_CACHE_MS) return this.cache.valeur;
    this.enCours ??= this.calculer(new Date(maintenant)).finally(() => (this.enCours = null));
    const valeur = await this.enCours;
    this.cache = { valeur, calculeLe: maintenant };
    return valeur;
  }

  /** A appeler apres une modification qui change la reponse (tests, import d'une feuille). */
  oublier(): void {
    this.cache = null;
  }

  private async calculer(maintenant: Date): Promise<InstantaneMineurs> {
    const ids = new Set<string>();
    const licences = new Set<string>();

    const dates = await this.joueurs.find({
      where: { dateNaissance: Not(IsNull()) },
      select: { id: true, licence: true, dateNaissance: true },
    });
    for (const j of dates) {
      const age = ageAu(j.dateNaissance, maintenant);
      if (age !== null && age < AGE_PROTEGE) {
        ids.add(j.id);
        if (j.licence) licences.add(j.licence);
      }
    }

    const toutes = await this.equipes.find({ select: { id: true, categorie: true, saisonId: true } });
    const protegees = toutes.filter((e) => categorieProtegee(e.categorie));
    const equipes = new Set(protegees.map((e) => e.id));

    // Les joueurs alignes CETTE saison dans une equipe protegee (une date de naissance connue prime : elle a deja tranche).
    const saisons = await this.saisons.find({ select: { id: true, actif: true, anneeDebut: true } });
    const courante = saisons.find((s) => s.actif) ?? [...saisons].sort((a, b) => b.anneeDebut - a.anneeDebut)[0];
    const actuelles = new Set(protegees.filter((e) => e.saisonId === courante?.id).map((e) => e.id));
    if (actuelles.size > 0) {
      const liste = [...actuelles];
      const matchs = await this.matchs.find({
        where: [{ equipeDomId: In(liste) }, { equipeExtId: In(liste) }],
        select: { id: true, equipeDomId: true, equipeExtId: true },
      });
      const cotes = new Map(
        matchs.map((m) => [m.id, { dom: actuelles.has(m.equipeDomId ?? ""), ext: actuelles.has(m.equipeExtId ?? "") }]),
      );
      if (cotes.size > 0) {
        const lignes = await this.compos.find({
          where: { matchId: In([...cotes.keys()]) },
          select: { matchId: true, cote: true, licence: true },
        });
        const datees = new Set(dates.filter((j) => j.licence).map((j) => j.licence));
        for (const c of lignes) if (c.licence && cotes.get(c.matchId)?.[c.cote] && !datees.has(c.licence)) licences.add(c.licence);
        const parLicence = licences.size
          ? await this.joueurs.find({ where: { licence: In([...licences]) }, select: { id: true, dateNaissance: true } })
          : [];
        for (const j of parLicence) if (ageAu(j.dateNaissance, maintenant) === null) ids.add(j.id);
      }
    }
    return { ids, licences, equipes };
  }
}
