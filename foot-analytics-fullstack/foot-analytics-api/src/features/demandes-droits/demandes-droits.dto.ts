// src/features/demandes-droits/demandes-droits.dto.ts

import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";

import { CATEGORIES_SIGNALEMENT, OBJETS_DEMANDE, STATUTS_DEMANDE, TYPES_DEMANDE } from "./referentiel-demandes";

export class SignalerErreurDto {
  @IsString() @MaxLength(80) joueurId: string;
  @IsIn(CATEGORIES_SIGNALEMENT) categorie: string;
}

export class EnregistrerDemandeDto {
  @IsIn(TYPES_DEMANDE.filter((t) => t !== "signalement")) type: string;
  @IsIn(OBJETS_DEMANDE) objet: string;
  /** Identifiant technique seulement (jamais un nom). */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: "cibleId : identifiant technique uniquement." })
  cibleId?: string;
}

export class FiltreDemandesDto {
  @IsOptional() @IsIn(STATUTS_DEMANDE) statut?: string;
}

export class MajDemandeDto {
  @IsIn(STATUTS_DEMANDE) statut: string;
}
