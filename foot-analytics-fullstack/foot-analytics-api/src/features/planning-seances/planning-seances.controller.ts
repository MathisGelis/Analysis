// src/features/planning-seances/planning-seances.controller.ts
//
// Planned sessions are private to the team: only an account that manages the team (of its club, season open) reads or changes them.

import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";

import { Acces } from "@/features/acces/acces.decorator";
import { AccesService } from "@/features/acces/acces.service";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { SuppressionDto } from "@/openapi/reponses.dto";

import { EnregistrerSeancePlanifieeDto, ModifierSeancePlanifieeDto, SeancePlanifieeDto } from "./planning-seances.dto";
import { PlanningSeancesService } from "./planning-seances.service";

@Controller("planning-seances")
export class PlanningSeancesController {
  constructor(
    private svc: PlanningSeancesService,
    private acces: AccesService,
  ) {}

  @ApiOkResponse({ type: [SeancePlanifieeDto] })
  @Get()
  async lister(@Acces() ctx: ContexteAcces, @Query("equipeId") equipeId?: string, @Query("du") du?: string, @Query("au") au?: string) {
    if (!equipeId) throw new BadRequestException("equipeId requis.");
    await this.acces.equipeGeree(ctx, equipeId);
    return this.svc.lister(equipeId, du, au);
  }

  @ApiCreatedResponse({ type: SeancePlanifieeDto })
  @Post()
  async creer(@Acces() ctx: ContexteAcces, @Body() dto: EnregistrerSeancePlanifieeDto) {
    return this.svc.creer(await this.acces.equipeGeree(ctx, dto.equipeId), dto);
  }

  @ApiOkResponse({ type: SeancePlanifieeDto })
  @Patch(":id")
  async modifier(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: ModifierSeancePlanifieeDto) {
    const s = await this.svc.charger(id);
    return this.svc.modifier(await this.acces.equipeGeree(ctx, s.equipeId), s, dto);
  }

  @ApiOkResponse({ type: SuppressionDto })
  @Delete(":id")
  async supprimer(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    const s = await this.svc.charger(id);
    await this.acces.equipeGeree(ctx, s.equipeId);
    return this.svc.supprimer(s);
  }
}
