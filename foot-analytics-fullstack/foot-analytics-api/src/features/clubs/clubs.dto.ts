// src/features/clubs/clubs.dto.ts

import { IsOptional, IsString, Matches, ValidateIf } from "class-validator";

/** Une couleur ecrite "#rrggbb" : elle finit dans le dessin de l'ecusson et du maillot, rien d'autre n'est accepte. */
export const COULEUR_HEXA = /^#[0-9a-f]{6}$/i;

/** Pas d'identifiant ici : il vient de l'URL (modification) ou du serveur (creation), sinon un compte pourrait reecrire un autre club. */
export class UpsertClubDto {
  @IsString() nom: string;
  @IsOptional() @IsString() abbr?: string;
  @IsOptional() @IsString() ville?: string;
  @IsOptional() @IsString() numeroFff?: string;
  @ValidateIf((o: UpsertClubDto) => o.couleur !== undefined) @Matches(COULEUR_HEXA) couleur?: string;
  @IsOptional() @Matches(COULEUR_HEXA) couleur2?: string;
  @IsOptional() @IsString() logoUrl?: string;
}
