// src/openapi/reponses.dto.ts
//
// Formes des reponses que les controleurs construisent a la main (objets litteraux) : sans classe, le plugin Swagger
// ne peut pas les decrire. Ces classes ne servent qu'a la documentation OpenAPI : aucune n'est instanciee ni validee.

import { ApiProperty } from "@nestjs/swagger";

import { Match } from "@/features/matchs/match.entity";

/** Resultat calcule dont la forme n'est pas figee (rapports d'analyse, diagnostics de maintenance...) : objet libre. */
export class ResultatLibreDto {
  [cle: string]: unknown;
}

export class ConfirmationDto {
  @ApiProperty() ok: boolean;
}

export class SuppressionDto {
  @ApiProperty() ok: boolean;
  @ApiProperty() id: string;
}

export class SuppressionTactiqueDto {
  @ApiProperty() ok: boolean;
  @ApiProperty() supprime: boolean;
}

export class JetonsDto {
  @ApiProperty() token: string;
  @ApiProperty({ type: String, nullable: true, description: "Null : le client garde le jeton de rafraichissement deja recu." })
  refreshToken: string | null;
  @ApiProperty({ description: "Duree de validite du jeton d'acces, en secondes." }) expiresIn: number;
}

export class ProfilUtilisateurDto {
  @ApiProperty() id: string;
  @ApiProperty() login: string;
  @ApiProperty() prenom: string;
  @ApiProperty() nom: string;
  @ApiProperty() role: string;
  @ApiProperty({ type: String, nullable: true }) clubId: string | null;
  @ApiProperty({ type: [String], nullable: true }) equipeIds: string[] | null;
  @ApiProperty() toutesSaisons: boolean;
  @ApiProperty({ type: [String] }) saisonIds: string[];
  @ApiProperty() mustChangePassword: boolean;
  @ApiProperty({ type: String, nullable: true }) cguVersion: string | null;
}

export class SessionOuverteDto extends JetonsDto {
  @ApiProperty({ type: () => ProfilUtilisateurDto }) user: ProfilUtilisateurDto;
}

export class CompteAActiverDto {
  @ApiProperty() prenom: string;
  @ApiProperty() login: string;
}

export class LienActivationReponseDto {
  @ApiProperty({ description: "Jeton du lien, renvoye une seule fois." }) jeton: string;
  @ApiProperty() expireLe: string;
}

export class ChangementMotDePasseDto extends SessionOuverteDto {
  @ApiProperty() ok: boolean;
}

export class CreateurCompteDto {
  @ApiProperty() id: string;
  @ApiProperty() login: string;
  @ApiProperty() prenom: string;
  @ApiProperty() nom: string;
}

/** Un compte tel que l'API le renvoie : jamais le hash du mot de passe ni les compteurs internes. */
export class CompteDto extends ProfilUtilisateurDto {
  @ApiProperty() actif: boolean;
  @ApiProperty() verrouille: boolean;
  @ApiProperty({ type: String, nullable: true }) createdById: string | null;
  @ApiProperty({ type: String }) createdAt: string;
  @ApiProperty({ type: String, nullable: true }) derniereActivite: string | null;
  @ApiProperty({ type: String, nullable: true }) desactiveLe: string | null;
  @ApiProperty({ type: String, nullable: true }) verrouilleJusqua: string | null;
  @ApiProperty({ type: String, nullable: true }) cguAccepteesLe: string | null;
  @ApiProperty({ type: () => CreateurCompteDto, nullable: true }) createur: CreateurCompteDto | null;
  @ApiProperty() createurSupprime: boolean;
}

export class CompteCreeDto extends CompteDto {
  @ApiProperty({ description: "Mot de passe initial, renvoye une seule fois a la creation." }) initialPassword: string;
}

export class AdresseCalendrierReponseDto {
  @ApiProperty({ type: String, nullable: true }) calendrierUrl: string | null;
  @ApiProperty({ type: String, nullable: true }) calendrierSynchroLe: string | null;
}

export class StatEquipeReponseDto {
  @ApiProperty() joueurId: string;
  @ApiProperty() equipeId: string;
  @ApiProperty({ type: Number, nullable: true }) buts: number | null;
  @ApiProperty({ type: Number, nullable: true }) passesDecisives: number | null;
}

export class PageRapportDto {
  @ApiProperty() id: string;
  @ApiProperty() titre: string;
  @ApiProperty() contenu: string;
  @ApiProperty({ enum: ["modele", "analyse"] }) groupe: "modele" | "analyse";
}

/** Corps multipart d'un import d'un seul fichier. */
export class FichierUniqueDto {
  @ApiProperty({ type: "string", format: "binary" }) file: unknown;
}

/** Corps multipart d'un import de plusieurs fichiers. */
export class FichiersMultiplesDto {
  @ApiProperty({ type: "array", items: { type: "string", format: "binary" } }) files: unknown[];
}

/** Corps de POST /equipes/clone-saison. */
export class CloneSaisonDto {
  @ApiProperty() clubId: string;
  @ApiProperty() fromSaisonId: string;
  @ApiProperty() toSaisonId: string;
}

/** Une ligne de GET /matchs : le match et ce que le compte courant peut en faire. */
export class MatchListeDto extends Match {
  @ApiProperty({ description: "Le compte peut modifier ce match." }) modifiable: boolean;
}

export class DroitsMatchDto {
  @ApiProperty() modifier: boolean;
  @ApiProperty({ enum: ["libre", "renseigner"] }) dispositifs: "libre" | "renseigner";
}

/** GET /matchs/:id : le match avec ses compositions, evenements et arbitres, et les droits du compte courant. */
export class MatchDetailDto extends Match {
  @ApiProperty({ type: () => DroitsMatchDto }) droits: DroitsMatchDto;
}
