// src/features/analyse/analyse.controller.ts

import { ApiOkResponse } from "@nestjs/swagger";
import { PageRapportDto, ResultatLibreDto } from "@/openapi/reponses.dto";
import { BadRequestException, Controller, Get, Param, Query, StreamableFile } from "@nestjs/common";

import { Acces } from "@/features/acces/acces.decorator";
import { AccesService } from "@/features/acces/acces.service";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { filtrerPourCompte } from "@/features/acces/filtre-compte";
import { MineursService } from "@/features/acces/mineurs.service";
import { JournalAuditService } from "@/features/audit/journal-audit.service";

import { DESCRIPTION_PAGES, lirePages, PAGES_RAPPORT } from "./rapport-pptx-contenu";
import { PrematchService } from "./prematch.service";
import { SituationService } from "./situation.service";
import { AnalyseService } from "./analyse.service";

@Controller("analyse")
export class AnalyseController {
  constructor(
    private svc: AnalyseService,
    private prematchSvc: PrematchService,
    private situationSvc: SituationService,
    private acces: AccesService,
    private journal: JournalAuditService,
    private mineurs: MineursService,
  ) {}

  // Equipe consultable et saison ouverte ; sans precision, un compte aux saisons restreintes obtient la saison actuelle.
  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("club/:clubId")
  async rapport(
    @Acces() ctx: ContexteAcces,
    @Param("clubId") clubId: string,
    @Query("equipeId") equipeId?: string,
    @Query("saisonId") saisonId?: string,
  ) {
    const portee = await this.acces.portee(ctx, { equipeId, saisonId });
    const equipesGerees = await this.acces.idsEquipesGerees(ctx);
    return this.svc.rapportClub(clubId, portee, { donneesPrivees: ctx.gereClub(clubId), equipesGerees });
  }

  /** Dispositif joue (d'apres les matchs renseignes) et dernier onze d'un club, ou de l'une de ses equipes. */
  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("club/:clubId/situation")
  async situation(
    @Acces() ctx: ContexteAcces,
    @Param("clubId") clubId: string,
    @Query("equipeId") equipeId?: string,
    @Query("saisonId") saisonId?: string,
  ) {
    const portee = await this.acces.portee(ctx, { equipeId, saisonId });
    return this.situationSvc.situation(clubId, { equipeId: portee.equipeId ?? null, saisonId: portee.saisonId ?? null });
  }

  /** Dynamique de toutes les equipes du championnat de `equipeId`. */
  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("poule")
  async poule(@Acces() ctx: ContexteAcces, @Query("equipeId") equipeId: string) {
    await this.acces.equipe(ctx, equipeId);
    return this.svc.dynamiquePoule(equipeId);
  }

  /** Rapport pre-match : mon equipe contre le club `adversaireId` (match optionnel). */
  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("prematch")
  async prematch(
    @Acces() ctx: ContexteAcces,
    @Query("equipeId") equipeId: string,
    @Query("adversaireId") adversaireId: string,
    @Query("matchId") matchId?: string,
  ) {
    if (!equipeId || !adversaireId) throw new BadRequestException("equipeId et adversaireId sont requis");
    await this.acces.equipe(ctx, equipeId);
    if (matchId) await this.acces.match(ctx, matchId);
    return this.prematchSvc.rapport(equipeId, adversaireId, matchId || null);
  }

  /** Les pages du rapport d'avant-match en PowerPoint, pour que le front propose le choix des pages a produire. */
  @ApiOkResponse({ type: [PageRapportDto] })
  @Get("prematch/pages")
  pagesRapport() {
    return PAGES_RAPPORT.map((id) => ({ id, ...DESCRIPTION_PAGES[id] }));
  }

  /**
   * Rapport pre-match au format de la presentation du staff (.pptx). `pages` : les pages voulues, separees par des
   * virgules (toutes par defaut) ; les champs inconnus restent vides, a completer dans PowerPoint.
   */
  @ApiOkResponse({
    description: "Fichier .pptx",
    content: {
      "application/vnd.openxmlformats-officedocument.presentationml.presentation": { schema: { type: "string", format: "binary" } },
    },
  })
  @Get("prematch/export")
  async prematchExport(
    @Acces() ctx: ContexteAcces,
    @Query("equipeId") equipeId: string,
    @Query("adversaireId") adversaireId: string,
    @Query("matchId") matchId?: string,
    @Query("pages") pages?: string,
    @Query("format") format?: string,
    @Query("apercu") apercu?: string,
  ) {
    if (!equipeId || !adversaireId) throw new BadRequestException("equipeId et adversaireId sont requis");
    if (format !== undefined && format !== "pptx" && format !== "pdf") throw new BadRequestException("format : pptx ou pdf");
    const pdf = format === "pdf";
    const choisies = lirePages(pages);
    if ("erreur" in choisies) throw new BadRequestException(choisies.erreur);
    await this.acces.equipe(ctx, equipeId);
    if (matchId) await this.acces.match(ctx, matchId);
    const { fichier, nom } = await this.prematchSvc.exporterPptx(
      equipeId,
      adversaireId,
      matchId || null,
      choisies,
      pdf ? "pdf" : "pptx",
      (corps) => filtrerPourCompte(ctx, corps, this.mineurs),
    );
    if (!apercu)
      await this.journal.noter(pdf ? "export.pdf" : "export.pptx", {
        acteur: ctx.compte,
        cible: `club:${adversaireId}`,
        cibleClubId: adversaireId,
        details: { equipeId, matchId: matchId || null, pages: choisies.length },
      });
    return new StreamableFile(fichier, {
      type: pdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      disposition: `${apercu ? "inline" : "attachment"}; filename="${nom}"`,
    });
  }
}
