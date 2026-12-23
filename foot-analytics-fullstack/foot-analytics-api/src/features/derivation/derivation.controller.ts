// src/features/derivation/derivation.controller.ts

import { ApiCreatedResponse, ApiOkResponse, ApiResponse } from "@nestjs/swagger";
import { ResultatLibreDto } from "@/openapi/reponses.dto";
import { Controller, Get, HttpCode, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";

import { Acces } from "@/features/acces/acces.decorator";
import { AdministrateurGuard } from "@/features/acces/administrateur.guard";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { AdminGuard } from "@/features/auth/auth.guards";

import { DerivationService } from "./derivation.service";
import { ReconstructionTacheService } from "./reconstruction-tache.service";

@Controller("derivation")
export class DerivationController {
  constructor(
    private svc: DerivationService,
    private taches: ReconstructionTacheService,
  ) {}

  // Reconstruit effectifs (tous clubs) + classement depuis les matchs, en attendant la fin (scripts, tests). L'ecran
  // passe par la tache de fond ci-dessous : derriere le relais Vercel, une requete de plus de 2 minutes est coupee (502).
  @ApiCreatedResponse({ type: ResultatLibreDto })
  @Post("rebuild")
  @UseGuards(AdministrateurGuard)
  rebuild() {
    return this.svc.rebuildAll();
  }

  // Lance la reconstruction en tache de fond (ou rejoint celle en cours) : 202 et l'etat de la tache, a suivre ci-dessous.
  // Administrateurs, et tout compte qui vient d'importer des feuilles (une fois par lot).
  @ApiResponse({ status: 202, type: ResultatLibreDto })
  @Post("rebuild/tache")
  @HttpCode(202)
  lancerReconstruction(@Acces() ctx: ContexteAcces) {
    return ctx.admin ? this.taches.lancer() : this.taches.lancerApresImport(ctx.compte.id);
  }

  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("rebuild/tache/:id")
  etatReconstruction(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    const etat = this.taches.etat(id);
    if (!etat) throw new NotFoundException("Reconstruction inconnue (l'API a peut-être redémarré) : relance-la.");
    // Le message technique de l'erreur reste a l'administrateur (et dans le journal du serveur).
    return etat.erreur && !ctx.admin ? { ...etat, erreur: "le recalcul a échoué, préviens l'administrateur" } : etat;
  }

  @ApiCreatedResponse({ type: ResultatLibreDto })
  @Post("joueurs")
  @UseGuards(AdministrateurGuard)
  joueurs() {
    return this.svc.recomputeJoueurs();
  }

  @ApiCreatedResponse({ type: ResultatLibreDto })
  @Post("classement")
  @UseGuards(AdministrateurGuard)
  classement() {
    return this.svc.rebuildClassement();
  }

  // Maintenance (admin) : simulation par defaut, ?appliquer=true pour reclasser les cartons verts.
  @ApiCreatedResponse({ type: ResultatLibreDto })
  @Post("maintenance/cartons-verts")
  @UseGuards(AdminGuard)
  cartonsVerts(@Query("appliquer") appliquer?: string) {
    return this.svc.reclasserCartonsVerts(appliquer === "true");
  }

  // Maintenance (admin) : efface les dispositifs "4-4-2 / 4-2-3-1" inventes par l'ancien import. Simulation par defaut.
  @ApiCreatedResponse({ type: ResultatLibreDto })
  @Post("maintenance/formations-inventees")
  @UseGuards(AdminGuard)
  formationsInventees(@Query("appliquer") appliquer?: string) {
    return this.svc.effacerFormationsInventees(appliquer === "true");
  }
}
