// src/features/fmi/feuille-papier.dto.ts
//
// Une feuille de match PAPIER saisie dans un formulaire a la maniere de la feuille (la photo reste dans le navigateur du compte :
// elle n'est jamais envoyee ni conservee). Le meme controle qu'une feuille FMI numerique : un compte qui l'importe est trace.

import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

/** Date « 18/01/2026 » (la feuille) ou « 2026-01-18 » (le champ date du formulaire). */
const DATE = /^(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})$/;
const LICENCE = /^\d{6,12}$/;

export class LigneJoueurPapierDto {
  @IsOptional() @IsInt() @Min(1) @Max(99) numero?: number;
  @IsOptional() @IsString() @Matches(LICENCE, { message: "licence : 6 a 12 chiffres." }) licence?: string;
  @IsString() @MinLength(1) @MaxLength(60) nom: string;
  @IsOptional() @IsString() @MaxLength(60) prenom?: string;
  /** Les onze premieres lignes de la feuille sont les titulaires, les suivantes les remplacants. */
  @IsBoolean() titulaire: boolean;
  @IsOptional() @IsBoolean() capitaine?: boolean;
  /** Carton recu ; le motif ecrit a la main n'est pas repris (texte libre). */
  @IsOptional() @IsIn(["jaune", "rouge"]) carton?: "jaune" | "rouge";
  @IsOptional() @IsInt() @Min(0) @Max(130) minuteCarton?: number;
  /** Case « blesse » cochee : seul le fait est retenu, jamais le type de blessure (donnee de sante). */
  @IsOptional() @IsBoolean() blesse?: boolean;
}

export class MembreBancPapierDto {
  @IsString() @MinLength(1) @MaxLength(80) nomComplet: string;
  @IsOptional() @IsString() @Matches(LICENCE, { message: "licence : 6 a 12 chiffres." }) licence?: string;
  /** D : dirigeant, E : educateur, M : encadrement medical, R : responsable. */
  @IsIn(["D", "E", "M", "R"]) fonction: "D" | "E" | "M" | "R";
}

export class OfficielPapierDto {
  @IsIn(["centre", "assistant1", "assistant2", "remplacant"]) role: "centre" | "assistant1" | "assistant2" | "remplacant";
  @IsString() @MinLength(1) @MaxLength(80) nomComplet: string;
  @IsOptional() @IsString() @Matches(LICENCE, { message: "licence : 6 a 12 chiffres." }) licence?: string;
}

export class FeuillePapierDto {
  @IsString() @Matches(/^\d{5,12}$/, { message: "numeroMatch : 5 a 12 chiffres." }) numeroMatch: string;
  @IsString() @Matches(DATE, { message: "date : JJ/MM/AAAA ou AAAA-MM-JJ." }) date: string;
  @IsOptional() @IsString() @Matches(/^\d{1,2}[:hH]\d{2}$/, { message: "heure : HH:MM." }) heure?: string;
  @IsOptional() @IsString() @MaxLength(120) competition?: string;
  @IsOptional() @IsString() @MaxLength(20) poule?: string;
  @IsOptional() @IsString() @MaxLength(20) journee?: string;
  @IsOptional() @IsString() @MaxLength(80) terrain?: string;
  @IsString() @MinLength(2) @MaxLength(80) equipeRecevante: string;
  @IsString() @MinLength(2) @MaxLength(80) equipeVisiteuse: string;
  @IsInt() @Min(0) @Max(99) scoreRecevant: number;
  @IsInt() @Min(0) @Max(99) scoreVisiteur: number;

  @IsArray() @ArrayMaxSize(25) @ValidateNested({ each: true }) @Type(() => LigneJoueurPapierDto) compoRecevante: LigneJoueurPapierDto[];
  @IsArray() @ArrayMaxSize(25) @ValidateNested({ each: true }) @Type(() => LigneJoueurPapierDto) compoVisiteuse: LigneJoueurPapierDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => MembreBancPapierDto)
  bancRecevant?: MembreBancPapierDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => MembreBancPapierDto)
  bancVisiteur?: MembreBancPapierDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => OfficielPapierDto) officiels?: OfficielPapierDto[];
}
