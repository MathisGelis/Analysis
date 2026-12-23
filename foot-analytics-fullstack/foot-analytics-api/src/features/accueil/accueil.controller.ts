// src/features/accueil/accueil.controller.ts

import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import { Body, Controller, Get, Post } from "@nestjs/common";

import { Acces } from "@/features/acces/acces.decorator";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { SansClub } from "@/features/auth/sans-club.decorator";

import { ChoisirClubDto, EtatAccueilDto, SuivreEquipesDto } from "./accueil.dto";
import { AccueilService } from "./accueil.service";

@Controller("accueil")
export class AccueilController {
  constructor(private readonly svc: AccueilService) {}

  @SansClub() @ApiOkResponse({ type: EtatAccueilDto }) @Get() etat(@Acces() ctx: ContexteAcces) {
    return this.svc.etat(ctx);
  }
  @SansClub() @ApiCreatedResponse({ type: EtatAccueilDto }) @Post("club") club(@Acces() ctx: ContexteAcces, @Body() dto: ChoisirClubDto) {
    return this.svc.choisirClub(ctx, dto.clubId);
  }
  @ApiCreatedResponse({ type: EtatAccueilDto }) @Post("equipes") equipes(@Acces() ctx: ContexteAcces, @Body() dto: SuivreEquipesDto) {
    return this.svc.suivre(ctx, dto.equipeIds);
  }
}
