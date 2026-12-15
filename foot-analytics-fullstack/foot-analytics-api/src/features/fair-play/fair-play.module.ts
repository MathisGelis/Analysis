// src/features/fair-play/fair-play.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { AccesModule } from "@/features/acces/acces.module";
import { Club } from "@/features/clubs/club.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Match } from "@/features/matchs/match.entity";

import { FairPlayController } from "./fair-play.controller";
import { FairPlayService } from "./fair-play.service";
import { PointsFairPlay } from "./points-fair-play.entity";

@Module({
  imports: [AccesModule, TypeOrmModule.forFeature([PointsFairPlay, Equipe, Club, Match])],
  controllers: [FairPlayController],
  providers: [FairPlayService],
})
export class FairPlayModule {}
