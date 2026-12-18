// src/features/conservation/conservation.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { ObservationAdversaire } from "@/features/apres-match/observation-adversaire.entity";
import { Session } from "@/features/auth/session.entity";
import { InvitationDirect } from "@/features/direct/invitation-direct.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Exercice } from "@/features/exercices/exercice.entity";
import { StatJoueurEquipe } from "@/features/joueurs/stat-joueur-equipe.entity";
import { RapportScouting } from "@/features/scouting/rapport-scouting.entity";
import { Tactique } from "@/features/tactiques/tactique.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { IaEntrainement } from "@/features/ia/ia-entrainement.entity";
import { DemandeDroit } from "@/features/demandes-droits/demande-droit.entity";
import { EffacementsModule } from "@/features/effacements/effacements.module";
import { ConservationService } from "./conservation.service";

@Module({
  imports: [
    EffacementsModule,
    TypeOrmModule.forFeature([
      Blessure,
      DemandeDroit,
      IaEntrainement,
      Saison,
      Match,
      Equipe,
      Composition,
      EvenementMatch,
      EvenementDirect,
      NoteJoueurMatch,
      BilanMatch,
      ObservationAdversaire,
      InvitationDirect,
      Tactique,
      StatJoueurEquipe,
      Entrainement,
      RapportScouting,
      Joueur,
      Utilisateur,
      Session,
      Exercice,
    ]),
  ],
  providers: [ConservationService],
  exports: [ConservationService],
})
export class ConservationModule {}
