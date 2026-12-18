// src/features/blessures/blessures.controller.ts
//
// Donnees medicales : etanches par club puis par equipe. Une blessure appartient au club qui l'a saisie (clubId) : seuls
// les comptes de ce club la lisent ou la modifient, et hors administrateur seulement pour les joueurs d'une equipe
// qu'ils gerent (aucune equipe geree : aucune blessure). Elle ne suit pas le joueur s'il change de club, et
// aucune autre route (stats, exports, recherche, fiches, IA) ne la restitue. Chaque lecture et ecriture est tracee dans
// le journal d'audit (sans le contenu medical).

import { ApiOkResponse } from "@nestjs/swagger";
import { SuppressionDto } from "@/openapi/reponses.dto";
import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from "@nestjs/common";

import { Acces } from "@/features/acces/acces.decorator";
import { AccesService } from "@/features/acces/acces.service";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { JournalAuditService } from "@/features/audit/journal-audit.service";

import { Blessure } from "./blessure.entity";
import { ROLES_DETAIL_MEDICAL } from "./referentiel-blessures";
import { UpsertBlessureDto } from "./blessures.dto";
import { BlessuresService } from "./blessures.service";

@Controller("blessures")
export class BlessuresController {
  constructor(
    private svc: BlessuresService,
    private acces: AccesService,
    private journal: JournalAuditService,
  ) {}

  /** La blessure saisie par mon club, d'une saison ouverte (404 sinon : on ne revele pas qu'elle existe). */
  private async exigerBlessure(ctx: ContexteAcces, id: string): Promise<Blessure> {
    const b = await this.svc.findOne(id);
    const ids = await this.acces.idsJoueursDeMesEquipes(ctx);
    if (!ctx.gereClub(b.clubId) || !ctx.voitDate(b.dateDebut) || (ids && !ids.has(b.joueurId))) {
      throw new NotFoundException(`Blessure ${id} introuvable`);
    }
    return b;
  }

  /**
   * La disponibilite (statut, dates, retour estime) est pour tout le staff ; la zone et la gravite, plus medicales, ne sont montrees
   * qu'aux referents et a l'administrateur. Les autres comptes du club les recoivent vides.
   */
  private pourCompte<T extends Pick<Blessure, "localisation" | "gravite">>(ctx: ContexteAcces, b: T): T {
    return ROLES_DETAIL_MEDICAL.includes(ctx.compte.role) ? b : { ...b, localisation: null as never, gravite: null as never };
  }

  private tracer(
    ctx: ContexteAcces,
    action: "medical.lecture" | "medical.ecriture",
    b: Pick<Blessure, "id" | "joueurId" | "clubId"> | null,
    details?: Record<string, unknown>,
  ) {
    return this.journal.noter(action, {
      acteur: ctx.compte,
      cible: b ? `blessure:${b.id}` : null,
      cibleClubId: b?.clubId ?? ctx.clubId,
      details: { joueurId: b?.joueurId, ...details },
    });
  }

  @Get() async list(@Acces() ctx: ContexteAcces, @Query("joueurId") joueurId?: string) {
    const toutes = await this.svc.findAll(joueurId);
    const ids = await this.acces.idsJoueursDeMesEquipes(ctx); // une seule fois par requete
    const miennes = toutes.filter((b) => ctx.gereClub(b.clubId) && ctx.voitDate(b.dateDebut) && (!ids || ids.has(b.joueurId)));
    await this.journal.noter("medical.lecture", {
      acteur: ctx.compte,
      cibleClubId: ctx.clubId,
      details: { nombre: miennes.length, joueurId: joueurId ?? null },
    });
    return miennes.map((b) => this.pourCompte(ctx, b));
  }

  @Get(":id") async get(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    const b = await this.exigerBlessure(ctx, id);
    await this.tracer(ctx, "medical.lecture", b);
    return this.pourCompte(ctx, b);
  }

  @Post() async create(@Acces() ctx: ContexteAcces, @Body() dto: UpsertBlessureDto) {
    const joueur = await this.acces.joueurDeMesEquipes(ctx, dto.joueurId);
    if (!ctx.voitDate(dto.dateDebut)) throw new NotFoundException("Saison introuvable");
    // Le club qui saisit est le proprietaire de la donnee (l'administrateur saisit pour le club du joueur).
    const cree = await this.svc.create({ ...dto, clubId: ctx.admin ? joueur.clubId : ctx.clubId });
    await this.tracer(ctx, "medical.ecriture", cree, { operation: "creation" });
    return this.pourCompte(ctx, cree);
  }

  @Patch(":id") async update(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: UpsertBlessureDto) {
    await this.exigerBlessure(ctx, id);
    if (dto.joueurId) await this.acces.joueurDeMesEquipes(ctx, dto.joueurId); // pas de transfert vers un joueur hors de mes equipes
    if (dto.dateDebut !== undefined && !ctx.voitDate(dto.dateDebut)) throw new NotFoundException("Saison introuvable");
    const maj = await this.svc.update(id, dto);
    await this.tracer(ctx, "medical.ecriture", maj, { operation: "modification" });
    return this.pourCompte(ctx, maj);
  }

  @ApiOkResponse({ type: SuppressionDto }) @Delete(":id") async remove(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    const b = await this.exigerBlessure(ctx, id);
    const r = await this.svc.remove(id);
    await this.tracer(ctx, "medical.ecriture", b, { operation: "suppression" });
    return r;
  }
}
