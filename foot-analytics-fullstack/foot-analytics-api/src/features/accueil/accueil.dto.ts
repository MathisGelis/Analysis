// src/features/accueil/accueil.dto.ts

import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsString, MaxLength } from "class-validator";

export class ChoisirClubDto {
  @IsString() @MaxLength(100) clubId: string;
}
export class SuivreEquipesDto {
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(100, { each: true }) equipeIds: string[];
}

export class ClubAccueilDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
  @ApiProperty() couleur: string;
  @ApiProperty({ type: String, nullable: true }) couleur2: string | null;
  @ApiProperty({ description: "Feuilles importees par ce compte ou figure le club." }) feuilles: number;
}
export class EquipeAccueilDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
  @ApiProperty({ type: String, nullable: true }) saison: string | null;
  @ApiProperty() feuilles: number;
  @ApiProperty() joueurs: number;
  @ApiProperty({ description: "Des joueurs y sont deja rattaches." }) suivie: boolean;
}
export class EtatAccueilDto {
  @ApiProperty({ type: () => ClubAccueilDto, nullable: true, description: "Null : le club reste a choisir." }) club: ClubAccueilDto | null;
  @ApiProperty({ description: "Feuilles importees par ce compte." }) feuilles: number;
  @ApiProperty({ type: () => [ClubAccueilDto], description: "Clubs proposables, le plus present d'abord. Vide une fois le club choisi." })
  clubs: ClubAccueilDto[];
  @ApiProperty({ type: () => [EquipeAccueilDto] }) equipes: EquipeAccueilDto[];
}
