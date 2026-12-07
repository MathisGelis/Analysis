// src/features/classement/lib/fair-play.ts
//
// Fair-play points: same rule as the API (features/fair-play/calcul-fair-play.ts), applied live while the staff types.
// The weights come from the API response; the threshold rule is the one of the league's sheet.

/** Total from which the first point is lost, then one more point every `PAS_POINT` total points. */
export const SEUIL_PREMIER_POINT = 38;
export const PAS_POINT = 5;
export const MAX_PAR_DUREE = 99;

export interface LigneFairPlay {
  equipeId: string;
  nom: string;
  mienne: boolean;
  sanctions: number[];
  total: number;
  pointsPerdus: number;
}

export interface TableauFairPlay {
  durees: string[];
  poids: number[];
  lignes: LigneFairPlay[];
}

/** A typed count kept as a whole number between 0 and the cap; anything else reads as 0. */
export const compteValide = (v: unknown): number => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.min(MAX_PAR_DUREE, Math.max(0, n)) : 0;
};

/** Weighted total of the counts. */
export const totalSanctions = (sanctions: readonly number[], poids: readonly number[]): number =>
  poids.reduce((somme, p, i) => somme + p * compteValide(sanctions[i]), 0);

/** Points lost in the standings: 0 below the threshold, then 1 per started band of 5 (38-42: 1, 43-47: 2, 48-52: 3, 53-57: 4...). */
export const pointsPerdus = (total: number): number =>
  total < SEUIL_PREMIER_POINT ? 0 : Math.floor((total - SEUIL_PREMIER_POINT) / PAS_POINT) + 1;
