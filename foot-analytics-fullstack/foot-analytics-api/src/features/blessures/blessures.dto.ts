// src/features/blessures/blessures.dto.ts

import { IsBoolean, IsIn, IsOptional, IsString } from "class-validator";

import { GRAVITES, STATUTS_SAISIS, ZONES_ACCEPTEES } from "./referentiel-blessures";

/** Une blessure : zone, gravite, statut et dates, choisis dans des listes. Aucun texte libre n'est accepte. */
export class UpsertBlessureDto {
  @IsString() joueurId: string;
  @IsOptional() @IsIn(ZONES_ACCEPTEES as string[], { message: "Choisis une zone du corps dans la liste." }) localisation?: string;
  @IsOptional() @IsIn(GRAVITES as string[], { message: "La gravité est Legere, Moyenne ou Grave." }) gravite?: string;
  @IsOptional() @IsString() dateDebut?: string;
  @IsOptional() @IsString() retourEstime?: string;
  @IsOptional() @IsIn(STATUTS_SAISIS as string[], { message: "Le statut est Indisponible, Reprise ou Retabli." }) statut?: string;
  /** Confirme l'enregistrement malgre un chevauchement avec une blessure existante. */
  @IsOptional() @IsBoolean() forcer?: boolean;
}
