// src/features/auth/sans-club.decorator.ts

import { SetMetadata } from "@nestjs/common";

/**
 * @SansClub() : route ouverte a un referent invite qui n'a pas encore choisi son club (accueil d'un nouveau club, import de ses feuilles).
 * Tout le reste lui repond 403 CLUB_A_CHOISIR : sans club, il n'a aucun perimetre.
 */
export const SANS_CLUB_KEY = "sansClub";
export const SansClub = () => SetMetadata(SANS_CLUB_KEY, true);
