// src/features/exercices/exercices.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { AccesModule } from "@/features/acces/acces.module";
import { Club } from "@/features/clubs/club.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { Exercice } from "./exercice.entity";
import { ExercicesController } from "./exercices.controller";
import { ExercicesService } from "./exercices.service";

@Module({
  imports: [AccesModule, TypeOrmModule.forFeature([Exercice, Utilisateur, Club])],
  controllers: [ExercicesController],
  providers: [ExercicesService],
})
export class ExercicesModule {}
