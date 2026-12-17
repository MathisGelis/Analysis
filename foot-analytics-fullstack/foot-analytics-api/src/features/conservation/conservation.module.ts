// src/features/conservation/conservation.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { Session } from "@/features/auth/session.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { ConservationService } from "./conservation.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([Blessure, Saison, Match, Equipe, Composition, EvenementMatch, EvenementDirect, Joueur, Utilisateur, Session]),
  ],
  providers: [ConservationService],
  exports: [ConservationService],
})
export class ConservationModule {}
