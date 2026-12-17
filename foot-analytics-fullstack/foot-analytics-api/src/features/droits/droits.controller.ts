// src/features/droits/droits.controller.ts
//
// Exercice des droits des personnes, reserve aux administrateurs (acces, portabilite, effacement, opposition).
//   POST /droits/joueurs/recherche { q }    retrouver un joueur (nom, prenom ou licence) : en POST, le nom ne va pas dans l'adresse
//   GET  /droits/joueurs/:id/export         tout ce que l'app sait de lui (JSON)
//   POST /droits/joueurs/:id/effacement     { simulation } : apercu, ou effacement definitif
//   POST /droits/comptes/recherche, GET /droits/comptes/:id/export, POST /droits/comptes/:id/effacement   idem pour un compte

import { ApiOkResponse } from "@nestjs/swagger";
import { Body, Controller, Get, Header, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

import { Acces } from "@/features/acces/acces.decorator";
import { AdministrateurGuard } from "@/features/acces/administrateur.guard";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { ResultatLibreDto } from "@/openapi/reponses.dto";

import { DroitsService } from "./droits.service";

export class RechercheDroitsDto {
  /** Nom, prenom, licence ou identifiant : dans le corps (POST), jamais dans l'adresse, qui reste dans les journaux des serveurs. */
  @IsString() @MinLength(2) @MaxLength(80) q: string;
}

export class EffacementDto {
  /** Vrai : compte ce qui serait efface sans rien modifier. */
  @IsOptional() @IsBoolean() simulation?: boolean;
}

@UseGuards(AdministrateurGuard)
@Controller("droits")
export class DroitsController {
  constructor(private svc: DroitsService) {}

  @ApiOkResponse({ type: ResultatLibreDto })
  @Post("joueurs/recherche")
  @HttpCode(200)
  joueurs(@Body() dto: RechercheDroitsDto) {
    return this.svc.chercherJoueurs(dto.q);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Header("Cache-Control", "no-store")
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
  @Post("comptes/recherche")
  @HttpCode(200)
  comptes(@Body() dto: RechercheDroitsDto) {
    return this.svc.chercherComptes(dto.q);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Header("Cache-Control", "no-store")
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
