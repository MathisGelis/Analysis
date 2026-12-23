// src/features/fmi/fmi.module.ts

import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { MulterModule } from "@nestjs/platform-express";

import { MatchsModule } from "@/features/matchs/matchs.module";
import { ClubsModule } from "@/features/clubs/clubs.module";
import { DerivationModule } from "@/features/derivation/derivation.module";
import { ArbitresModule } from "@/features/arbitres/arbitres.module";
import { CoachsModule } from "@/features/coachs/coachs.module";
import { EquipesModule } from "@/features/equipes/equipes.module";
import { SaisonsModule } from "@/features/saisons/saisons.module";

import { entierPositif } from "./fmi-limites";
import { FmiService } from "./fmi.service";
import { FmiController } from "./fmi.controller";

@Module({
  imports: [
    // Limites d'upload (memoire) : fileSize -> 413, files -> 400.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        limits: {
          fileSize: entierPositif(cfg.get("FMI_MAX_FILE_BYTES"), 10 * 1024 * 1024),
          files: entierPositif(cfg.get("FMI_MAX_FILES"), 20),
        },
      }),
    }),
    MatchsModule,
    ClubsModule,
    DerivationModule,
    ArbitresModule,
    CoachsModule,
    EquipesModule,
    SaisonsModule,
  ],
  controllers: [FmiController],
  providers: [FmiService],
  exports: [FmiService],
})
export class FmiModule {}
