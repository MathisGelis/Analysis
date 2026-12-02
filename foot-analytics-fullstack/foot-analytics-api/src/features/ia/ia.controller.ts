// src/features/ia/ia.controller.ts
//
// Routes de l'IA : reservees a l'administrateur (entrainer, consulter, activer un modele).

import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse } from "@nestjs/swagger";
import { ResultatLibreDto } from "@/openapi/reponses.dto";
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Req, UseGuards } from "@nestjs/common";

import { AdministrateurGuard } from "@/features/acces/administrateur.guard";

import { LancerEntrainementDto, PlanningDto } from "./ia.dto";
import { IaService } from "./ia.service";

@UseGuards(AdministrateurGuard)
@Controller("ia")
export class IaController {
  constructor(private readonly svc: IaService) {}

  /** Modele actif, entrainement en cours, dernier entrainement, donnees disponibles. */
  @ApiOkResponse({ type: ResultatLibreDto }) @Get("etat") etat() {
    return this.svc.etat();
  }

  /** Lance un entrainement en arriere-plan (409 s'il y en a deja un) ; suivre sa progression avec `resume`. */
  @ApiCreatedResponse({ type: ResultatLibreDto }) @Post("entrainements") lancer(
    @Req() req: { user: { sub: string } },
    @Body() dto: LancerEntrainementDto,
  ) {
    return this.svc.lancer(req.user.sub, dto);
  }
  @ApiOkResponse({ type: [ResultatLibreDto] }) @Get("entrainements") liste() {
    return this.svc.liste();
  }
  @ApiOkResponse({ type: ResultatLibreDto }) @Get("entrainements/:id") detail(@Param("id") id: string) {
    return this.svc.detail(id);
  }
  /** Progression et statut, sans le resultat detaille : fait pour etre interroge regulierement. */
  @ApiOkResponse({ type: ResultatLibreDto }) @Get("entrainements/:id/resume") resume(@Param("id") id: string) {
    return this.svc.resume(id);
  }
  @ApiOkResponse({ type: ResultatLibreDto }) @Post("entrainements/:id/annuler") @HttpCode(200) annuler(@Param("id") id: string) {
    return this.svc.annuler(id);
  }

  /** Le reentrainement automatique du mercredi : actif ou non, prochain passage, dernier passage et son verdict. */
  @ApiOkResponse({ type: ResultatLibreDto }) @Get("planning") planning() {
    return this.svc.planning();
  }
  /** Active ou suspend le reentrainement automatique. */
  @ApiOkResponse({ type: ResultatLibreDto }) @Put("planning") definirPlanning(@Body() dto: PlanningDto) {
    return this.svc.definirPlanning(dto.actif);
  }

  @ApiOkResponse({ type: [ResultatLibreDto] }) @Get("modeles") modeles() {
    return this.svc.listeModeles();
  }
  /** Retire le modele actif : l'application reprend son moteur a regles. */
  @ApiNoContentResponse() @Post("modeles/desactiver") @HttpCode(204) async desactiver() {
    await this.svc.desactiver();
  }
  @ApiNoContentResponse() @Post("modeles/:id/activer") @HttpCode(204) async activer(@Param("id") id: string) {
    await this.svc.activer(id);
  }
  @ApiNoContentResponse() @Delete("modeles/:id") @HttpCode(204) async supprimer(@Param("id") id: string) {
    await this.svc.supprimerModele(id);
  }
}
