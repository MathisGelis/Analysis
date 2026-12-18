// src/features/droits/droits.module.ts

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { ObservationAdversaire } from "@/features/apres-match/observation-adversaire.entity";
import { RapportScouting } from "@/features/scouting/rapport-scouting.entity";
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { Session } from "@/features/auth/session.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { DemandeDroit } from "@/features/demandes-droits/demande-droit.entity";
import { EffacementsModule } from "@/features/effacements/effacements.module";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Exercice } from "@/features/exercices/exercice.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { StatJoueurEquipe } from "@/features/joueurs/stat-joueur-equipe.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Match } from "@/features/matchs/match.entity";
import { Tactique } from "@/features/tactiques/tactique.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { DroitsController } from "./droits.controller";
import { DroitsService } from "./droits.service";

@Module({
  imports: [
    EffacementsModule,
    TypeOrmModule.forFeature([
      Joueur,
      Utilisateur,
      Session,
      Blessure,
      NoteJoueurMatch,
      StatJoueurEquipe,
      Composition,
      EvenementMatch,
      EvenementDirect,
      Entrainement,
      Tactique,
      Match,
      Exercice,
      JournalAudit,
      BilanMatch,
      ObservationAdversaire,
      RapportScouting,
      DemandeDroit,
    ]),
  ],
  controllers: [DroitsController],
  providers: [DroitsService],
})
export class DroitsModule {}
