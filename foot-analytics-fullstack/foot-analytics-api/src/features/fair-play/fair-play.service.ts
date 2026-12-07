// src/features/fair-play/fair-play.service.ts

import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";

import { Equipe } from "@/features/equipes/equipe.entity";
import { Club } from "@/features/clubs/club.entity";

import { DUREES, POIDS, pointsPerdus, totalSanctions } from "./calcul-fair-play";
import { EnregistrerFairPlayDto, FairPlayReponseDto } from "./fair-play.dto";
import { PointsFairPlay } from "./points-fair-play.entity";

const versTableau = (r: PointsFairPlay): number[] => [r.s1, r.s2, r.s3, r.s4a7, r.s8a6m, r.s6ma2a];

@Injectable()
export class FairPlayService {
  constructor(
    @InjectRepository(PointsFairPlay) private points: Repository<PointsFairPlay>,
    @InjectRepository(Equipe) private equipes: Repository<Equipe>,
    @InjectRepository(Club) private clubs: Repository<Club>,
  ) {}

  /** The teams of the same league (season + competition + pool) as `equipe`, itself included. */
  private async championnat(equipe: Equipe): Promise<Equipe[]> {
    return this.equipes.find({
      where: {
        saisonId: equipe.saisonId ?? (IsNull() as never),
        competitionLibelle: equipe.competitionLibelle ?? (IsNull() as never),
        poule: equipe.poule ?? (IsNull() as never),
      },
    });
  }

  /** The table of the league of `equipe`: one line per team, with the counts entered by the club of `equipe`. */
  async lire(equipe: Equipe): Promise<FairPlayReponseDto> {
    const equipesLigue = await this.championnat(equipe);
    const saisies = await this.points.find({ where: { equipeSaisieId: equipe.id, clubId: equipe.clubId } });
    const parEquipe = new Map(saisies.map((s) => [s.equipeId, s]));
    const clubs = await this.clubs.findByIds(equipesLigue.map((e) => e.clubId));
    const nomClub = new Map(clubs.map((c) => [c.id, c.nom]));
    const lignes = equipesLigue
      .map((e) => {
        const sanctions = parEquipe.has(e.id) ? versTableau(parEquipe.get(e.id)!) : POIDS.map(() => 0);
        const total = totalSanctions(sanctions);
        return {
          equipeId: e.id,
          nom: nomClub.get(e.clubId) ?? e.nom,
          mienne: e.id === equipe.id,
          sanctions,
          total,
          pointsPerdus: pointsPerdus(total),
        };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    return { durees: [...DUREES], poids: [...POIDS], lignes };
  }

  /** Saves the counts of the teams of the league (only teams of that league are accepted), then returns the table. */
  async enregistrer(equipe: Equipe, dto: EnregistrerFairPlayDto): Promise<FairPlayReponseDto> {
    const ligue = new Set((await this.championnat(equipe)).map((e) => e.id));
    const hors = dto.lignes.find((l) => !ligue.has(l.equipeId));
    if (hors) throw new BadRequestException("Une equipe n'est pas dans ce championnat.");
    const existantes = await this.points.find({ where: { equipeSaisieId: equipe.id, clubId: equipe.clubId } });
    const parEquipe = new Map(existantes.map((e) => [e.equipeId, e]));
    const aSauver = dto.lignes.map((l) => {
      const [s1, s2, s3, s4a7, s8a6m, s6ma2a] = l.sanctions;
      const ligne =
        parEquipe.get(l.equipeId) ?? this.points.create({ clubId: equipe.clubId, equipeSaisieId: equipe.id, equipeId: l.equipeId });
      return Object.assign(ligne, { s1, s2, s3, s4a7, s8a6m, s6ma2a });
    });
    await this.points.save(aSauver);
    return this.lire(equipe);
  }
}
