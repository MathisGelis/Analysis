// src/features/effacements/effacements.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { EffacementJoueur } from "./effacement-joueur.entity";
import { EffacementsService } from "./effacements.service";

@Module({
  imports: [TypeOrmModule.forFeature([EffacementJoueur])],
  providers: [EffacementsService],
  exports: [EffacementsService],
})
export class EffacementsModule {}
