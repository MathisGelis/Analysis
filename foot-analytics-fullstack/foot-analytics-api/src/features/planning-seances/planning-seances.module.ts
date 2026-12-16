// src/features/planning-seances/planning-seances.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { AccesModule } from "@/features/acces/acces.module";
import { Exercice } from "@/features/exercices/exercice.entity";

import { PlanningSeancesController } from "./planning-seances.controller";
import { PlanningSeancesService } from "./planning-seances.service";
import { SeancePlanifiee } from "./seance-planifiee.entity";

@Module({
  imports: [AccesModule, TypeOrmModule.forFeature([SeancePlanifiee, Exercice])],
  controllers: [PlanningSeancesController],
  providers: [PlanningSeancesService],
})
export class PlanningSeancesModule {}
