// src/features/fair-play/fair-play.controller.ts

import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import { ApiOkResponse } from "@nestjs/swagger";

import { Acces } from "@/features/acces/acces.decorator";
import { AccesService } from "@/features/acces/acces.service";
import { ContexteAcces } from "@/features/acces/contexte-acces";

import { EnregistrerFairPlayDto, FairPlayReponseDto } from "./fair-play.dto";
import { FairPlayService } from "./fair-play.service";

/** Fair-play points of the league of a team: private to the club, the team must be in the account's scope. */
@Controller("fair-play/equipes/:equipeId")
export class FairPlayController {
  constructor(
    private svc: FairPlayService,
    private acces: AccesService,
  ) {}

  @ApiOkResponse({ type: FairPlayReponseDto })
  @Get()
  async lire(@Acces() ctx: ContexteAcces, @Param("equipeId") equipeId: string) {
    return this.svc.lire(await this.acces.equipeGeree(ctx, equipeId));
  }

  @ApiOkResponse({ type: FairPlayReponseDto })
  @Put()
  async enregistrer(@Acces() ctx: ContexteAcces, @Param("equipeId") equipeId: string, @Body() dto: EnregistrerFairPlayDto) {
    return this.svc.enregistrer(await this.acces.equipeGeree(ctx, equipeId), dto);
  }
}
