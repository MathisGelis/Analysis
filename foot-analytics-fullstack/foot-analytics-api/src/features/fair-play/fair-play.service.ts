// src/features/fair-play/fair-play.service.ts

import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Repository } from "typeorm";

import { representantes } from "@/features/classement/doublons-equipes";
import { Club } from "@/features/clubs/club.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Match } from "@/features/matchs/match.entity";

import { DUREES, POIDS, pointsPerdus, totalSanctions } from "./calcul-fair-play";
import { EnregistrerFairPlayDto, FairPlayReponseDto } from "./fair-play.dto";
import { PointsFairPlay } from "./points-fair-play.entity";

const versTableau = (r: PointsFairPlay): number[] => [r.s1, r.s2, r.s3, r.s4a7, r.s8a6m, r.s6ma2a];

/** The league of a team, with the same club counted once: a short name ("FCLCR") and the full name ("FC Lyon Croix Rousse") are one club. */
interface Ligue {
  equipes: Equipe[];
  /** For each team of the league: the team that stands for its club (itself unless it is a duplicate). */
  representante: Map<string, string>;
  nomClub: Map<string, string>;
}

@Injectable()
export class FairPlayService {
  constructor(
    @InjectRepository(PointsFairPlay) private points: Repository<PointsFairPlay>,
    @InjectRepository(Equipe) private equipes: Repository<Equipe>,
    @InjectRepository(Club) private clubs: Repository<Club>,
    @InjectRepository(Match) private matchs: Repository<Match>,
  ) {}

  /** The teams of the same league (season + competition + pool) as `equipe`, itself included, duplicated clubs grouped. */
  private async ligue(equipe: Equipe): Promise<Ligue> {
    const equipes = await this.equipes.find({
      where: {
        saisonId: equipe.saisonId ?? (IsNull() as never),
        competitionLibelle: equipe.competitionLibelle ?? (IsNull() as never),
        poule: equipe.poule ?? (IsNull() as never),
      },
    });
    const ids = new Set(equipes.map((e) => e.id));
    const clubs = await this.clubs.find({ where: { id: In([...new Set(equipes.map((e) => e.clubId))]) } });
    const nomClub = new Map(clubs.map((c) => [c.id, c.nom]));
    // Two teams of the same league that have a match against each other are never the same club.
    const rencontres = (await this.matchs.find({ where: { equipeDomId: In([...ids]) }, select: { equipeDomId: true, equipeExtId: true } }))
      .filter((m) => m.equipeDomId && m.equipeExtId && ids.has(m.equipeExtId))
      .map((m) => ({ dom: m.equipeDomId, ext: m.equipeExtId }));
    const representante = representantes(
      equipes.map((e) => ({ id: e.id, clubId: e.clubId, nomClub: nomClub.get(e.clubId) ?? e.nom })),
      rencontres,
    );
    return { equipes, representante, nomClub };
  }

  /** The table of the league of `equipe`: one line per club, with the counts entered by the club of `equipe`. */
  async lire(equipe: Equipe): Promise<FairPlayReponseDto> {
    const ligue = await this.ligue(equipe);
    const saisies = await this.points.find({ where: { equipeSaisieId: equipe.id, clubId: equipe.clubId } });
    const miens = ligue.representante.get(equipe.id) ?? equipe.id;
    const lignes = ligue.equipes
      .filter((e) => ligue.representante.get(e.id) === e.id)
      .map((e) => {
        // A club that was entered twice (before the duplicates were grouped): its counts add up.
        const sanctions = POIDS.map(() => 0);
        for (const s of saisies.filter((x) => ligue.representante.get(x.equipeId) === e.id))
          versTableau(s).forEach((v, i) => (sanctions[i] += v));
        const total = totalSanctions(sanctions);
        return {
          equipeId: e.id,
          nom: ligue.nomClub.get(e.clubId) ?? e.nom,
          mienne: e.id === miens,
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
    const ligue = await this.ligue(equipe);
    const ids = new Set(ligue.equipes.map((e) => e.id));
    if (dto.lignes.some((l) => !ids.has(l.equipeId))) throw new BadRequestException("Une equipe n'est pas dans ce championnat.");
    const existantes = await this.points.find({ where: { equipeSaisieId: equipe.id, clubId: equipe.clubId } });
    const parEquipe = new Map(existantes.map((e) => [e.equipeId, e]));
    const aSauver: PointsFairPlay[] = [];
    const aSupprimer: PointsFairPlay[] = [];
    for (const l of dto.lignes) {
      // Always saved under the team that stands for the club, so a club is never counted under two teams.
      const rep = ligue.representante.get(l.equipeId) ?? l.equipeId;
      const [s1, s2, s3, s4a7, s8a6m, s6ma2a] = l.sanctions;
      const ligne = parEquipe.get(rep) ?? this.points.create({ clubId: equipe.clubId, equipeSaisieId: equipe.id, equipeId: rep });
      aSauver.push(Object.assign(ligne, { s1, s2, s3, s4a7, s8a6m, s6ma2a }));
      for (const autre of existantes) if (autre.equipeId !== rep && ligue.representante.get(autre.equipeId) === rep) aSupprimer.push(autre);
    }
    if (aSupprimer.length) await this.points.remove(aSupprimer);
    await this.points.save(aSauver);
    return this.lire(equipe);
  }
}
