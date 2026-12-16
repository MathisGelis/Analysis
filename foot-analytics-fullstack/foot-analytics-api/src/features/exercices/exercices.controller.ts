// src/features/exercices/exercices.controller.ts

import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";

import { Acces } from "@/features/acces/acces.decorator";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { SuppressionDto } from "@/openapi/reponses.dto";

import { EnregistrerExerciceDto, ExerciceDto, ReferentielExercicesDto } from "./exercices.dto";
import { ExercicesService } from "./exercices.service";

/** Exercise library: shipped examples (read-only) plus the exercises shared by the coaches of a club. */
@Controller("exercices")
export class ExercicesController {
  constructor(private svc: ExercicesService) {}

  @ApiOkResponse({ type: ReferentielExercicesDto })
  @Get("referentiel")
  referentiel() {
    return this.svc.referentiel();
  }

  @ApiOkResponse({ type: [ExerciceDto] })
  @Get()
  lister(@Acces() ctx: ContexteAcces) {
    return this.svc.lister(ctx);
  }

  @ApiOkResponse({ type: ExerciceDto })
  @Get(":id")
  lire(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    return this.svc.lire(ctx, id);
  }

  @ApiCreatedResponse({ type: ExerciceDto })
  @Post()
  creer(@Acces() ctx: ContexteAcces, @Body() dto: EnregistrerExerciceDto) {
    return this.svc.creer(ctx, dto);
  }

  @ApiCreatedResponse({ type: ExerciceDto })
  @Post(":id/dupliquer")
  dupliquer(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    return this.svc.dupliquer(ctx, id);
  }

  @ApiOkResponse({ type: ExerciceDto })
  @Patch(":id")
  modifier(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: EnregistrerExerciceDto) {
    return this.svc.modifier(ctx, id, dto);
  }

  @ApiOkResponse({ type: SuppressionDto })
  @Delete(":id")
  supprimer(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    return this.svc.supprimer(ctx, id);
  }
}
