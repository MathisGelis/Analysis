// src/features/exercices/exercices.service.ts

import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { ContexteAcces } from "@/features/acces/contexte-acces";
import { Club } from "@/features/clubs/club.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { EXEMPLES_EXERCICES } from "./exemples-exercices";
import { Exercice } from "./exercice.entity";
import { EnregistrerExerciceDto, ExerciceDto, ReferentielExercicesDto } from "./exercices.dto";
import { CATEGORIES_EXERCICE, FAMILLES_THEMES } from "./referentiel-exercices";
import { validerSchema } from "./schema-exercice";

export const TERRAINS_EXERCICE = ["30 × 20 m", "40 × 30 m", "Demi-terrain", "Terrain entier"];

@Injectable()
export class ExercicesService implements OnApplicationBootstrap {
  private readonly log = new Logger(ExercicesService.name);

  constructor(
    @InjectRepository(Exercice) private repo: Repository<Exercice>,
    @InjectRepository(Utilisateur) private comptes: Repository<Utilisateur>,
    @InjectRepository(Club) private clubs: Repository<Club>,
  ) {}

  /** The shipped examples are (re)written at start-up, by id: idempotent, and they are never editable so nothing of a club is lost. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.repo.save(EXEMPLES_EXERCICES.map((e) => this.repo.create({ ...e, clubId: null, auteurId: null, auteurNom: null })));
    } catch (e) {
      this.log.error(`Example exercises could not be written: ${(e as Error).message}`);
    }
  }

  referentiel(): ReferentielExercicesDto {
    return { categories: [...CATEGORIES_EXERCICE], familles: FAMILLES_THEMES, terrains: TERRAINS_EXERCICE };
  }

  /** Visible to the account: the shipped examples and the exercises of its own club (an administrator sees every club). */
  private visible(ctx: ContexteAcces, e: Exercice): boolean {
    return e.clubId === null || ctx.admin || (!!ctx.clubId && e.clubId === ctx.clubId);
  }

  /** Editable: a club exercise, by its author, a club referent or an administrator. Examples are never editable. */
  private modifiable(ctx: ContexteAcces, e: Exercice): boolean {
    if (e.clubId === null) return false;
    if (ctx.admin) return true;
    return e.clubId === ctx.clubId && (ctx.referent || e.auteurId === ctx.compte.id);
  }

  private versDto(ctx: ContexteAcces, e: Exercice): ExerciceDto {
    return {
      id: e.id,
      clubId: e.clubId,
      auteurId: e.auteurId,
      auteurNom: e.auteurNom,
      exemple: e.clubId === null,
      modifiable: this.modifiable(ctx, e),
      nom: e.nom,
      themes: e.themes,
      categories: e.categories,
      dureeMin: e.dureeMin,
      nbJoueurs: e.nbJoueurs,
      rpe: e.rpe,
      terrain: e.terrain,
      objectif: e.objectif,
      consignes: e.consignes,
      variantes: e.variantes,
      pointsAttention: e.pointsAttention,
      schema: e.schema,
      materielManuel: e.materielManuel,
      creeLe: new Date(e.creeLe).toISOString(),
      modifieLe: new Date(e.modifieLe).toISOString(),
    };
  }

  async lister(ctx: ContexteAcces): Promise<ExerciceDto[]> {
    const tous = await this.repo.find({ order: { nom: "ASC" } });
    return tous.filter((e) => this.visible(ctx, e)).map((e) => this.versDto(ctx, e));
  }

  private async charger(ctx: ContexteAcces, id: string): Promise<Exercice> {
    const e = await this.repo.findOne({ where: { id } });
    // Another club's exercise is "not found": its existence is not revealed.
    if (!e || !this.visible(ctx, e)) throw new NotFoundException(`Exercice ${id} introuvable`);
    return e;
  }

  async lire(ctx: ContexteAcces, id: string): Promise<ExerciceDto> {
    return this.versDto(ctx, await this.charger(ctx, id));
  }

  private async nomAuteur(ctx: ContexteAcces): Promise<string | null> {
    const u = await this.comptes.findOne({ where: { id: ctx.compte.id } });
    return u ? `${u.prenom} ${u.nom.charAt(0).toUpperCase()}.` : null;
  }

  /** The club a new exercise goes to: the account's own club; an administrator names one. */
  private async clubCible(ctx: ContexteAcces, clubId?: string): Promise<string> {
    const cible = ctx.admin ? (clubId ?? ctx.clubId) : ctx.clubId;
    if (!cible) throw new BadRequestException("Club requis : un administrateur doit indiquer le club (clubId).");
    if (ctx.admin && !(await this.clubs.findOne({ where: { id: cible } }))) throw new BadRequestException("Club inconnu.");
    return cible;
  }

  private appliquer(e: Exercice, dto: EnregistrerExerciceDto): void {
    e.nom = dto.nom.trim();
    if (!e.nom) throw new BadRequestException("Le nom de l'exercice est requis.");
    e.themes = [...new Set(dto.themes)];
    e.categories = [...new Set(dto.categories)];
    e.dureeMin = dto.dureeMin;
    e.nbJoueurs = dto.nbJoueurs;
    e.rpe = dto.rpe;
    e.terrain = dto.terrain ?? null;
    e.objectif = dto.objectif?.trim() || null;
    e.consignes = dto.consignes?.trim() || null;
    e.variantes = dto.variantes?.trim() || null;
    e.pointsAttention = dto.pointsAttention?.trim() || null;
    e.schema = validerSchema(dto.schema);
    e.materielManuel = [...new Set((dto.materielManuel ?? []).map((m) => m.trim()).filter(Boolean))];
  }

  async creer(ctx: ContexteAcces, dto: EnregistrerExerciceDto): Promise<ExerciceDto> {
    const e = this.repo.create({
      clubId: await this.clubCible(ctx, dto.clubId),
      auteurId: ctx.compte.id,
      auteurNom: await this.nomAuteur(ctx),
    });
    this.appliquer(e, dto);
    return this.versDto(ctx, await this.repo.save(e));
  }

  async modifier(ctx: ContexteAcces, id: string, dto: EnregistrerExerciceDto): Promise<ExerciceDto> {
    const e = await this.charger(ctx, id);
    if (e.clubId === null) throw new ForbiddenException("Exemple fourni : duplique-le pour le modifier.");
    if (!this.modifiable(ctx, e)) throw new ForbiddenException("Seul l'auteur ou un référent du club peut modifier cet exercice.");
    this.appliquer(e, dto);
    return this.versDto(ctx, await this.repo.save(e));
  }

  async supprimer(ctx: ContexteAcces, id: string): Promise<{ ok: true; id: string }> {
    const e = await this.charger(ctx, id);
    if (e.clubId === null) throw new ForbiddenException("Exemple fourni : il ne peut pas être supprimé.");
    if (!this.modifiable(ctx, e)) throw new ForbiddenException("Seul l'auteur ou un référent du club peut supprimer cet exercice.");
    await this.repo.remove(e);
    return { ok: true, id };
  }

  /** Copies an exercise (a shipped example or one of the club) into the account's club, as a new exercise it authors. */
  async dupliquer(ctx: ContexteAcces, id: string): Promise<ExerciceDto> {
    const source = await this.charger(ctx, id);
    const copie = this.repo.create({
      clubId: await this.clubCible(ctx, source.clubId ?? undefined),
      auteurId: ctx.compte.id,
      auteurNom: await this.nomAuteur(ctx),
      nom: `${source.nom} (copie)`.slice(0, 120),
      themes: [...source.themes],
      categories: [...source.categories],
      dureeMin: source.dureeMin,
      nbJoueurs: source.nbJoueurs,
      rpe: source.rpe,
      terrain: source.terrain,
      objectif: source.objectif,
      consignes: source.consignes,
      variantes: source.variantes,
      pointsAttention: source.pointsAttention,
      schema: JSON.parse(JSON.stringify(source.schema)),
      materielManuel: [...source.materielManuel],
    });
    return this.versDto(ctx, await this.repo.save(copie));
  }
}
