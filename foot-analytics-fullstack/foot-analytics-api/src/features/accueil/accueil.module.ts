// src/features/accueil/accueil.module.ts
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { Blessure } from "@/features/blessures/blessure.entity";
import { Club } from "@/features/clubs/club.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { JoueursModule } from "@/features/joueurs/joueurs.module";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { AccueilController } from "./accueil.controller";
import { AccueilService } from "./accueil.service";

@Module({
  imports: [TypeOrmModule.forFeature([Utilisateur, Match, Club, Equipe, Saison, Joueur, Blessure, Entrainement]), JoueursModule],
  controllers: [AccueilController],
  providers: [AccueilService],
})
export class AccueilModule {}
