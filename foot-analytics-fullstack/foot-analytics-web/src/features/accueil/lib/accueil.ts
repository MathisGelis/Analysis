// src/features/accueil/lib/accueil.ts
//
// Les cinq etapes de l'accueil d'un nouveau club, et ou reprendre. Fonctions pures.

import type { components } from "@/shared/lib/api-schema";

export type EtatAccueil = components["schemas"]["EtatAccueilDto"];
export type EquipeAccueil = components["schemas"]["EquipeAccueilDto"];

export const ETAPES = ["Vos feuilles", "Votre club", "Vos équipes", "Votre staff", "C'est prêt"] as const;
export const DERNIERE = ETAPES.length - 1;

/** L'etape gardee dans le navigateur, pour reprendre plus tard. */
export const CLE_ETAPE = "fa:accueil-etape";

export function lireEtape(brut: string | null): number | null {
  const n = brut === null || brut === "" ? NaN : Number(brut);
  return Number.isInteger(n) && n >= 0 && n <= DERNIERE ? n : null;
}

/** La derniere etape ouverte : sans feuille, la premiere ; sans club, la deuxieme ; ensuite toutes. */
export function etapeMax(e: EtatAccueil): number {
  if (e.club) return DERNIERE;
  return e.feuilles > 0 ? 1 : 0;
}

/** Ou reprendre : l'etape gardee si elle est ouverte, sinon la premiere qui reste a faire. */
export function etapeDeReprise(e: EtatAccueil, gardee: number | null): number {
  const max = etapeMax(e);
  if (gardee !== null && gardee <= max && !(e.club && gardee < 2)) return gardee;
  return e.club ? 2 : max;
}

/** Les equipes cochees au depart : celles deja suivies ; si aucune ne l'est encore, toutes. */
export function equipesCochees(equipes: readonly EquipeAccueil[]): Set<string> {
  const suivies = equipes.filter((x) => x.suivie);
  return new Set((suivies.length ? suivies : equipes).map((x) => x.id));
}

export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** "Dominique Ferrer" -> prenom et nom : le premier mot, puis tout le reste. Null s'il manque l'un des deux. */
export function prenomNom(saisie: string): { prenom: string; nom: string } | null {
  const [prenom, ...reste] = saisie.trim().split(/\s+/);
  const nom = reste.join(" ");
  return prenom && nom ? { prenom, nom } : null;
}
