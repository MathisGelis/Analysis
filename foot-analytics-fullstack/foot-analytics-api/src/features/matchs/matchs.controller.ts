// src/features/matchs/matchs.controller.ts

import { ApiOkResponse } from "@nestjs/swagger";
import { MatchDetailDto, MatchListeDto, SuppressionDto } from "@/openapi/reponses.dto";
import { Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query } from "@nestjs/common";

import { Acces } from "@/features/acces/acces.decorator";
import { AccesService } from "@/features/acces/acces.service";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { ClassementService } from "@/features/classement/classement.service";

import { DispositifsMatchDto, UpsertMatchDto, UpdateMatchDto } from "./matchs.dto";
import { MatchsService } from "./matchs.service";
import { refusSaisieDispositifs } from "./systeme";

@Controller("matchs")
export class MatchsController {
  constructor(
    private svc: MatchsService,
    private acces: AccesService,
    private classement: ClassementService,
  ) {}

  /**
   * Programmer ou modifier un match : l'un des deux clubs doit etre le mien et, de mon cote, l'equipe qui m'est attribuee
   * (l'administrateur est libre). La saison du match doit m'etre ouverte.
   */
  private async exigerMatchDeMonClub(
    ctx: ContexteAcces,
    m: {
      clubDom?: string;
      clubExt?: string;
      equipeDomId?: string | null;
      equipeExtId?: string | null;
      saisonId?: string | null;
      date?: string | null;
    },
  ) {
    // Ni par sa saison, ni par sa date (la saison se deduit de la date a la reconstruction) : rien dans une saison fermee.
    if (!ctx.voitSaison(m.saisonId) || !ctx.voitDate(m.date)) throw new NotFoundException("Saison introuvable");
    if (ctx.admin) return;
    if (!ctx.gereClub(m.clubDom) && !ctx.gereClub(m.clubExt)) throw new ForbiddenException("Ce match ne concerne pas ton club.");
    await this.acces.exigerEquipesDuMatch(ctx, m as any);
  }

  // Les matchs des saisons fermees au compte ne sont pas renvoyes ; `modifiable` dit si le compte peut modifier ou
  // supprimer chacun (le front ne propose pas ce que l'API refuserait).
  @ApiOkResponse({ type: [MatchListeDto] }) @Get() async list(@Acces() ctx: ContexteAcces, @Query("clubId") clubId?: string) {
    const matchs = ctx.filtrerSaison(await this.svc.findAll(clubId), (m) => m.saisonId);
    const modifiables = await this.acces.matchsModifiables(ctx, matchs);
    return matchs.map((m) => Object.assign(m, { modifiable: modifiables.has(m.id) }));
  }
  /**
   * Le match, avec ce que MON compte peut en faire (`droits`) : le front ne propose ni modification ni suppression que
   * l'API refuserait, et sait si un dispositif deja saisi est modifiable ou seulement a renseigner.
   */
  @ApiOkResponse({ type: MatchDetailDto }) @Get(":id") async get(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    const m = await this.acces.match(ctx, id);
    const modifier = await this.acces.peutModifierMatch(ctx, m);
    const trouve = await this.acces.sansBlessuresCachees(ctx, await this.svc.findOne(id));
    return Object.assign(trouve, { droits: { modifier, dispositifs: modifier ? "libre" : "renseigner" } });
  }
  @Post() async create(@Acces() ctx: ContexteAcces, @Body() dto: UpsertMatchDto) {
    await this.exigerMatchDeMonClub(ctx, dto);
    const cree = await this.svc.create(dto);
    await this.classement.recalculer(); // un score saisi change le classement
    return this.acces.sansBlessuresCachees(ctx, cree);
  }
  @Patch(":id") async update(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: UpdateMatchDto) {
    const actuel = await this.acces.matchGere(ctx, id);
    // Changer un club rendrait ses donnees medicales a un autre : un match mal attribue se corrige avec l'administrateur.
    // De meme pour l'equipe de l'autre club, qui dit lesquels de ses educateurs lisent ses blessures.
    const equipeAdverse = (club: string, avant: string | null, apres?: string | null) =>
      !ctx.gereClub(club) && apres !== undefined && (apres || null) !== (avant || null);
    if (
      equipeAdverse(actuel.clubDom, actuel.equipeDomId, dto.equipeDomId) ||
      equipeAdverse(actuel.clubExt, actuel.equipeExtId, dto.equipeExtId)
    )
      throw new ForbiddenException("Seul un administrateur peut changer l'équipe de l'autre club.");
    if (!ctx.admin && ((dto.clubDom ?? actuel.clubDom) !== actuel.clubDom || (dto.clubExt ?? actuel.clubExt) !== actuel.clubExt))
      throw new ForbiddenException("Seul un administrateur peut changer les clubs d'un match.");
    // Le match modifie doit lui aussi rester un match de mon club (pas de transfert a un autre club ou une autre equipe).
    await this.exigerMatchDeMonClub(ctx, { ...actuel, ...dto });
    const cotes = await this.acces.cotesMedicaux(ctx, actuel);
    const modifie = await this.svc.update(id, dto, (e) => e.type === "blessure" && !cotes.has(e.equipe));
    await this.classement.recalculer();
    return this.acces.sansBlessuresCachees(ctx, modifie);
  }
  /**
   * Saisir le systeme de jeu d'un match. Plus large que la modification : un dispositif vide peut etre renseigne sur le
   * match d'un autre club (releves sur les adversaires, base de la prediction de leur systeme) ; un dispositif deja saisi
   * ne se corrige que sur un match que l'on gere.
   */
  @Patch(":id/dispositifs") async dispositifs(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: DispositifsMatchDto) {
    const m = await this.acces.match(ctx, id);
    if (!ctx.voitDate(m.date)) throw new NotFoundException(`Match ${id} introuvable`);
    const refus = refusSaisieDispositifs(m, dto, await this.acces.peutModifierMatch(ctx, m));
    if (refus) throw new ForbiddenException(refus);
    const saisie: DispositifsMatchDto = {};
    if (dto.formationDom !== undefined) saisie.formationDom = dto.formationDom;
    if (dto.formationExt !== undefined) saisie.formationExt = dto.formationExt;
    return this.acces.sansBlessuresCachees(ctx, await this.svc.update(id, saisie));
  }
  @ApiOkResponse({ type: SuppressionDto }) @Delete(":id") async remove(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    await this.acces.matchGere(ctx, id);
    const supprime = await this.svc.remove(id);
    await this.classement.recalculer();
    return supprime;
  }
}
