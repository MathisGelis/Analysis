// src/features/demandes-droits/demandes-droits.controller.ts
//
//   POST  /demandes-droits/signalements   tout compte : signaler une erreur sur un joueur (categorie, sans texte libre)
//   GET   /demandes-droits                administrateur : le registre (filtre ?statut=)
//   POST  /demandes-droits                administrateur : enregistrer une demande recue d'une personne
//   PATCH /demandes-droits/:id            administrateur : changer le statut (en cours, traitee, refusee)

import { ApiOkResponse } from "@nestjs/swagger";
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";

import { Acces } from "@/features/acces/acces.decorator";
import { AdministrateurGuard } from "@/features/acces/administrateur.guard";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { ResultatLibreDto } from "@/openapi/reponses.dto";

import { EnregistrerDemandeDto, FiltreDemandesDto, MajDemandeDto, SignalerErreurDto } from "./demandes-droits.dto";
import { DemandesDroitsService } from "./demandes-droits.service";

@Controller("demandes-droits")
export class DemandesDroitsController {
  constructor(private svc: DemandesDroitsService) {}

  @ApiOkResponse({ type: ResultatLibreDto })
  @Post("signalements")
  @HttpCode(200)
  signaler(@Acces() ctx: ContexteAcces, @Body() dto: SignalerErreurDto) {
    return this.svc.signaler(ctx.compte, dto.joueurId, dto.categorie);
  }

  @UseGuards(AdministrateurGuard)
  @ApiOkResponse({ type: ResultatLibreDto })
  @Get()
  lister(@Query() f: FiltreDemandesDto) {
    return this.svc.lister(f.statut);
  }

  @UseGuards(AdministrateurGuard)
  @ApiOkResponse({ type: ResultatLibreDto })
  @Post()
  @HttpCode(200)
  enregistrer(@Acces() ctx: ContexteAcces, @Body() dto: EnregistrerDemandeDto) {
    return this.svc.enregistrer(ctx.compte, dto.type, dto.objet, dto.cibleId);
  }

  @UseGuards(AdministrateurGuard)
  @ApiOkResponse({ type: ResultatLibreDto })
  @Patch(":id")
  changerStatut(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: MajDemandeDto) {
    return this.svc.changerStatut(ctx.compte, id, dto.statut);
  }
}
