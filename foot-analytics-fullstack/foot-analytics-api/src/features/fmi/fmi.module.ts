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

import { FmiService } from "./fmi.service";
import { FmiController } from "./fmi.controller";

function positif(v: unknown, defaut: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : defaut;
}

@Module({
  imports: [
    // Limites d'upload (memoire) : fileSize -> 413, files -> 400.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        limits: {
          fileSize: positif(cfg.get("FMI_MAX_FILE_BYTES"), 10 * 1024 * 1024),
          files: positif(cfg.get("FMI_MAX_FILES"), 20),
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
})
export class FmiModule {}
