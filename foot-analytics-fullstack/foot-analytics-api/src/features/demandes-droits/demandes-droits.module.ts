// src/features/demandes-droits/demandes-droits.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";

import { DemandeDroit } from "./demande-droit.entity";
import { DemandesDroitsController } from "./demandes-droits.controller";
import { DemandesDroitsService } from "./demandes-droits.service";

@Module({
  imports: [TypeOrmModule.forFeature([DemandeDroit, Joueur, JournalAudit])],
  controllers: [DemandesDroitsController],
  providers: [DemandesDroitsService],
})
export class DemandesDroitsModule {}
