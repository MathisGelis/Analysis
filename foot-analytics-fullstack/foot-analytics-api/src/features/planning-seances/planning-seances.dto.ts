// src/features/planning-seances/planning-seances.dto.ts

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export const MAX_BLOCS = 20;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

export class BlocSeanceDto {
  @ApiProperty() @IsString() @MaxLength(64) exerciceId: string;
}

export class EnregistrerSeancePlanifieeDto {
  @ApiProperty() @IsString() @MaxLength(64) equipeId: string;
  @ApiProperty({ description: "YYYY-MM-DD" }) @IsString() @Matches(DATE, { message: "date : AAAA-MM-JJ" }) date: string;
  @ApiProperty({ description: "HH:MM" }) @IsString() @Matches(HEURE, { message: "heure : HH:MM" }) heure: string;
  @ApiProperty() @IsInt() @Min(15) @Max(300) dureePrevueMin: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) objectif?: string;
  @ApiProperty({ type: [BlocSeanceDto] })
  @IsArray()
  @ArrayMaxSize(MAX_BLOCS)
  @ValidateNested({ each: true })
  @Type(() => BlocSeanceDto)
  blocs: BlocSeanceDto[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() simultane?: boolean;
}

/** Partial update: only what is sent changes. The team and the date of a session do not move (plan a new one instead). */
export class ModifierSeancePlanifieeDto {
  @ApiPropertyOptional({ description: "HH:MM" }) @IsOptional() @IsString() @Matches(HEURE, { message: "heure : HH:MM" }) heure?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(15) @Max(300) dureePrevueMin?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) objectif?: string;
  @ApiPropertyOptional({ type: [BlocSeanceDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_BLOCS)
  @ValidateNested({ each: true })
  @Type(() => BlocSeanceDto)
  blocs?: BlocSeanceDto[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() simultane?: boolean;
}

export class SeancePlanifieeDto {
  @ApiProperty() id: string;
  @ApiProperty() equipeId: string;
  @ApiProperty() date: string;
  @ApiProperty() heure: string;
  @ApiProperty() dureePrevueMin: number;
  @ApiProperty({ nullable: true }) objectif: string | null;
  @ApiProperty({ type: [BlocSeanceDto] }) blocs: BlocSeanceDto[];
  @ApiProperty() simultane: boolean;
}
