// src/features/exercices/exercices.dto.ts

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

import { CATEGORIES_EXERCICE, IDS_THEMES } from "./referentiel-exercices";

const TERRAINS = ["30 × 20 m", "40 × 30 m", "Demi-terrain", "Terrain entier"];

export class SousThemeDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
}
export class FamilleThemesDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
  @ApiProperty({ type: [SousThemeDto] }) sousThemes: SousThemeDto[];
}
export class ReferentielExercicesDto {
  @ApiProperty({ type: [String] }) categories: string[];
  @ApiProperty({ type: [FamilleThemesDto] }) familles: FamilleThemesDto[];
  @ApiProperty({ type: [String] }) terrains: string[];
}

/** One element of the diagram, as stored and returned (see schema-exercice.ts for the rules). */
export class ElementSchemaDto {
  @ApiProperty({ description: "joueur, plot, jalon, cerceau, mannequin, ballon, but, minibut, echelle, passe or course" }) t: string;
  @ApiProperty() x: number;
  @ApiProperty() y: number;
  @ApiPropertyOptional({ description: "Player colour (joueur only)" }) couleur?: string;
  @ApiPropertyOptional({ description: "Orientation in degrees: 0, 45, 90 or 135 (but, minibut, echelle)" }) angle?: number;
  @ApiPropertyOptional({ description: "End point of an arrow (passe, course)" }) x2?: number;
  @ApiPropertyOptional() y2?: number;
}

export class EnregistrerExerciceDto {
  @ApiProperty() @IsString() @MaxLength(120) nom: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @IsIn([...IDS_THEMES], { each: true }) themes: string[];
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(9)
  @IsIn([...CATEGORIES_EXERCICE], { each: true })
  categories: string[];
  @ApiProperty() @IsInt() @Min(1) @Max(240) dureeMin: number;
  @ApiProperty() @IsInt() @Min(1) @Max(60) nbJoueurs: number;
  @ApiProperty() @IsInt() @Min(1) @Max(10) rpe: number;
  @ApiPropertyOptional() @IsOptional() @IsIn(TERRAINS) terrain?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) objectif?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) consignes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) variantes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) pointsAttention?: string;
  @ApiProperty({ type: [ElementSchemaDto], description: "Diagram elements, checked server-side (at most 120)" })
  @IsArray()
  schema: ElementSchemaDto[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  materielManuel?: string[];
  @ApiPropertyOptional({ description: "Administrators only: the club the exercise belongs to" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clubId?: string;
}

export class ExerciceDto {
  @ApiProperty() id: string;
  @ApiProperty({ nullable: true, description: "null = example shipped with the app" }) clubId: string | null;
  @ApiProperty({ nullable: true }) auteurId: string | null;
  @ApiProperty({ nullable: true }) auteurNom: string | null;
  @ApiProperty() exemple: boolean;
  @ApiProperty({ description: "Can the current account edit or delete it?" }) modifiable: boolean;
  @ApiProperty() nom: string;
  @ApiProperty({ type: [String] }) themes: string[];
  @ApiProperty({ type: [String] }) categories: string[];
  @ApiProperty() dureeMin: number;
  @ApiProperty() nbJoueurs: number;
  @ApiProperty() rpe: number;
  @ApiProperty({ nullable: true }) terrain: string | null;
  @ApiProperty({ nullable: true }) objectif: string | null;
  @ApiProperty({ nullable: true }) consignes: string | null;
  @ApiProperty({ nullable: true }) variantes: string | null;
  @ApiProperty({ nullable: true }) pointsAttention: string | null;
  @ApiProperty({ type: [ElementSchemaDto] }) schema: ElementSchemaDto[];
  @ApiProperty({ type: [String] }) materielManuel: string[];
  @ApiProperty() creeLe: string;
  @ApiProperty() modifieLe: string;
}
