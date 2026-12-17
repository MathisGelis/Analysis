// src/features/droits/droits.controller.ts
//
// Exercice des droits des personnes, reserve aux administrateurs (acces, portabilite, effacement, opposition).
//   GET  /droits/joueurs?q=                 retrouver un joueur (nom, prenom ou licence)
//   GET  /droits/joueurs/:id/export         tout ce que l'app sait de lui (JSON)
//   POST /droits/joueurs/:id/effacement     { simulation } : apercu, ou effacement definitif
//   GET  /droits/comptes?q=, GET /droits/comptes/:id/export, POST /droits/comptes/:id/effacement   idem pour un compte

import { ApiOkResponse } from "@nestjs/swagger";
import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { IsBoolean, IsOptional } from "class-validator";

import { Acces } from "@/features/acces/acces.decorator";
import { AdministrateurGuard } from "@/features/acces/administrateur.guard";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { ResultatLibreDto } from "@/openapi/reponses.dto";

import { DroitsService } from "./droits.service";

export class EffacementDto {
  /** Vrai : compte ce qui serait efface sans rien modifier. */
  @IsOptional() @IsBoolean() simulation?: boolean;
}

@UseGuards(AdministrateurGuard)
@Controller("droits")
export class DroitsController {
  constructor(private svc: DroitsService) {}

  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("joueurs")
  joueurs(@Query("q") q = "") {
    return this.svc.chercherJoueurs(q);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("joueurs/:id/export")
  exportJoueur(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    return this.svc.exporterJoueur(ctx.compte, id);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Post("joueurs/:id/effacement")
  @HttpCode(200)
  effacerJoueur(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: EffacementDto) {
    return this.svc.effacerJoueur(ctx.compte, id, dto.simulation !== false);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("comptes")
  comptes(@Query("q") q = "") {
    return this.svc.chercherComptes(q);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("comptes/:id/export")
  exportCompte(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    return this.svc.exporterCompte(ctx.compte, id);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Post("comptes/:id/effacement")
  @HttpCode(200)
  effacerCompte(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: EffacementDto) {
    return this.svc.effacerCompte(ctx.compte, id, dto.simulation !== false);
  }
}
