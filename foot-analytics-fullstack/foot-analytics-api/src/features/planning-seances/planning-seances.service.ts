// src/features/planning-seances/planning-seances.service.ts

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, In, IsNull, LessThanOrEqual, MoreThanOrEqual, Repository } from "typeorm";

import { Equipe } from "@/features/equipes/equipe.entity";
import { Exercice } from "@/features/exercices/exercice.entity";

import { EnregistrerSeancePlanifieeDto, ModifierSeancePlanifieeDto, SeancePlanifieeDto } from "./planning-seances.dto";
import { SeancePlanifiee } from "./seance-planifiee.entity";

/** A real calendar date: "2026-02-30" matches the pattern but does not exist. */
export function dateReelle(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

const MAX_SEANCES_PAR_LECTURE = 400;

@Injectable()
export class PlanningSeancesService {
  constructor(
    @InjectRepository(SeancePlanifiee) private repo: Repository<SeancePlanifiee>,
    @InjectRepository(Exercice) private exercices: Repository<Exercice>,
  ) {}

  private versDto(s: SeancePlanifiee): SeancePlanifieeDto {
    return {
      id: s.id,
      equipeId: s.equipeId,
      date: s.date,
      heure: s.heure,
      dureePrevueMin: s.dureePrevueMin,
      objectif: s.objectif,
      blocs: s.blocs,
      simultane: s.simultane,
    };
  }

  /** The exercises of a session must be ones the team's club can see: the shipped examples or its own (never another club's). */
  private async verifierBlocs(equipe: Equipe, ids: string[]): Promise<void> {
    const uniques = [...new Set(ids)];
    if (!uniques.length) return;
    const visibles = await this.exercices.find({
      where: [
        { id: In(uniques), clubId: IsNull() },
        { id: In(uniques), clubId: equipe.clubId },
      ],
      select: { id: true },
    });
    const connus = new Set(visibles.map((e) => e.id));
    if (uniques.some((id) => !connus.has(id)))
      throw new BadRequestException("Un exercice de la séance n'existe pas ou n'est pas dans la bibliothèque du club.");
  }

  async lister(equipeId: string, du?: string, au?: string): Promise<SeancePlanifieeDto[]> {
    for (const d of [du, au])
      if (d !== undefined && !(/^\d{4}-\d{2}-\d{2}$/.test(d) && dateReelle(d))) throw new BadRequestException("Dates : AAAA-MM-JJ.");
    const date = du && au ? Between(du, au) : du ? MoreThanOrEqual(du) : au ? LessThanOrEqual(au) : undefined;
    const lignes = await this.repo.find({
      where: { equipeId, ...(date ? { date } : {}) },
      order: { date: "ASC", heure: "ASC" },
      take: MAX_SEANCES_PAR_LECTURE,
    });
    return lignes.map((s) => this.versDto(s));
  }

  async creer(equipe: Equipe, dto: EnregistrerSeancePlanifieeDto): Promise<SeancePlanifieeDto> {
    if (!dateReelle(dto.date)) throw new BadRequestException("Date inexistante.");
    await this.verifierBlocs(
      equipe,
      dto.blocs.map((b) => b.exerciceId),
    );
    const s = await this.repo.save(
      this.repo.create({
        equipeId: equipe.id,
        date: dto.date,
        heure: dto.heure,
        dureePrevueMin: dto.dureePrevueMin,
        objectif: dto.objectif?.trim() || null,
        blocs: dto.blocs.map((b) => ({ exerciceId: b.exerciceId })),
        simultane: dto.simultane ?? false,
      }),
    );
    return this.versDto(s);
  }

  async charger(id: string): Promise<SeancePlanifiee> {
    const s = await this.repo.findOne({ where: { id } });
    if (!s) throw new NotFoundException(`Séance ${id} introuvable`);
    return s;
  }

  async modifier(equipe: Equipe, s: SeancePlanifiee, dto: ModifierSeancePlanifieeDto): Promise<SeancePlanifieeDto> {
    if (dto.blocs) {
      await this.verifierBlocs(
        equipe,
        dto.blocs.map((b) => b.exerciceId),
      );
      s.blocs = dto.blocs.map((b) => ({ exerciceId: b.exerciceId }));
    }
    if (dto.heure !== undefined) s.heure = dto.heure;
    if (dto.dureePrevueMin !== undefined) s.dureePrevueMin = dto.dureePrevueMin;
    if (dto.objectif !== undefined) s.objectif = dto.objectif.trim() || null;
    if (dto.simultane !== undefined) s.simultane = dto.simultane;
    return this.versDto(await this.repo.save(s));
  }

  async supprimer(s: SeancePlanifiee): Promise<{ ok: true; id: string }> {
    const id = s.id;
    await this.repo.remove(s);
    return { ok: true, id };
  }
}
