// src/features/fair-play/calcul-fair-play.ts
//
// Fair-play points: pure functions, no I/O.
// A team's sanctions are counted by suspension length; each length has a weight, the weighted sum is the team's
// total, and from a threshold on the team loses points in the standings.

/** Suspension lengths, in the order of the columns: 1 match, 2, 3, 4 to 7, 8 matches to 6 months, 6 months to 2 years. */
export const DUREES = ["1 match", "2 matchs", "3 matchs", "4 a 7 matchs", "8 matchs a 6 mois", "6 mois a 2 ans"] as const;

/** Points of one sanction for each length (same order as DUREES). */
export const POIDS = [2, 4, 5, 6, 8, 10] as const;

/** Total from which the first point is lost, then one more point every `PAS_POINT` total points. */
export const SEUIL_PREMIER_POINT = 38;
export const PAS_POINT = 5;

/** Number of sanctions kept per length (a sanity cap, not a rule). */
export const MAX_PAR_DUREE = 99;

/** Weighted total of the sanctions (missing or invalid counts are read as 0). */
export function totalSanctions(sanctions: readonly number[]): number {
  return POIDS.reduce((somme, poids, i) => somme + poids * Math.max(0, Math.trunc(Number(sanctions[i]) || 0)), 0);
}

/** Points lost in the standings: 0 below the threshold, then 1 per started band of 5 (38-42: 1, 43-47: 2, 48-52: 3, 53-57: 4...). */
export function pointsPerdus(total: number): number {
  if (total < SEUIL_PREMIER_POINT) return 0;
  return Math.floor((total - SEUIL_PREMIER_POINT) / PAS_POINT) + 1;
}
