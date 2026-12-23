// src/features/utilisateurs/utilisateurs.dto.ts

import { IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from "class-validator";

import { ROLES } from "./droits-comptes";

export class CreateUserDto {
  @IsString() @MaxLength(100) prenom: string;
  @IsString() @MaxLength(100) nom: string;
  /** Defaut : educateur ("user"). Un referent ne peut creer que des educateurs. */
  @IsOptional() @IsIn([...ROLES]) role?: string;
  @IsOptional() @IsString() @MaxLength(100) clubId?: string;
  /** Referent d'un club pas encore dans l'application : il le choisira dans ses propres feuilles (administrateur seulement). */
  @IsOptional() @IsBoolean() nouveauClub?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) equipeIds?: string[];
  /** Educateur : false = saison actuelle + `saisonIds` seulement. Absent = toutes les saisons. */
  @IsOptional() @IsBoolean() toutesSaisons?: boolean;
  /** Saisons passees consultables en plus de la saison actuelle (educateur, quand `toutesSaisons` est faux). */
  @IsOptional() @IsArray() @IsString({ each: true }) saisonIds?: string[];
}

export class UpdateUserDto {
  @IsOptional() @IsString() @MaxLength(100) prenom?: string;
  @IsOptional() @IsString() @MaxLength(100) nom?: string;
  @IsOptional() @IsIn([...ROLES]) role?: string;
  @IsOptional() @IsString() @MaxLength(100) clubId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) equipeIds?: string[];
  @IsOptional() @IsBoolean() toutesSaisons?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) saisonIds?: string[];
  /** Vrai : nouveau mot de passe temporaire tire au hasard (renvoye une fois), sessions du compte fermees. */
  @IsOptional() @IsBoolean() reinitialiserMotDePasse?: boolean;
  /** Faux : desactive le compte (plus de connexion, sessions fermees) ; vrai : le reactive. */
  @IsOptional() @IsBoolean() actif?: boolean;
}
