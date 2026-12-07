// src/features/fair-play/fair-play.dto.ts

import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";

import { MAX_PAR_DUREE } from "./calcul-fair-play";

/** The six counts of one team, one per suspension length. */
export class LigneFairPlayDto {
  @ApiProperty() @IsString() @MaxLength(64) equipeId: string;
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMinSize(6)
  @ArrayMaxSize(6)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(MAX_PAR_DUREE, { each: true })
  sanctions: number[];
}

export class EnregistrerFairPlayDto {
  @ApiProperty({ type: [LigneFairPlayDto] })
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => LigneFairPlayDto)
  lignes: LigneFairPlayDto[];
}

export class LigneFairPlayReponseDto {
  @ApiProperty() equipeId: string;
  @ApiProperty() nom: string;
  @ApiProperty() mienne: boolean;
  @ApiProperty({ type: [Number] }) sanctions: number[];
  @ApiProperty() total: number;
  @ApiProperty() pointsPerdus: number;
}

export class FairPlayReponseDto {
  @ApiProperty({ type: [String] }) durees: string[];
  @ApiProperty({ type: [Number] }) poids: number[];
  @ApiProperty({ type: [LigneFairPlayReponseDto] }) lignes: LigneFairPlayReponseDto[];
}
