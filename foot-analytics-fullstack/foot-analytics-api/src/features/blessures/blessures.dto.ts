// src/features/blessures/blessures.dto.ts

import { IsBoolean, IsIn, IsOptional, IsString } from "class-validator";

import { STATUTS_SAISIS, ZONES_ACCEPTEES } from "./referentiel-blessures";

/** Une blessure : zone, statut et dates, choisis dans des listes. Ni gravite ni texte libre. */
export class UpsertBlessureDto {
  @IsString() joueurId: string;
  @IsOptional() @IsIn(ZONES_ACCEPTEES as string[], { message: "Choisis une zone du corps dans la liste." }) localisation?: string;
  @IsOptional() @IsString() dateDebut?: string;
  @IsOptional() @IsString() retourEstime?: string;
  @IsOptional() @IsIn(STATUTS_SAISIS as string[], { message: "Le statut est Indisponible, Reprise ou Rétabli." }) statut?: string;
  /** Confirme l'enregistrement malgre un chevauchement avec une blessure existante. */
  @IsOptional() @IsBoolean() forcer?: boolean;
}
