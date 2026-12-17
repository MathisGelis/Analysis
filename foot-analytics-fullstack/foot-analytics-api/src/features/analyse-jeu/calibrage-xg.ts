// Calibrage du xG sur les tirs du club : le modele de reference (distance, angle) est ajuste, doucement, par ce que le club marque
// reellement. Un facteur multiplicatif unique, borne, qui ne pese que ce que le volume de tirs positionnes permet : en dessous de
// MIN_TIRS il vaut 1 (le modele de reference seul), il atteint son plein poids a TIRS_PLEIN tirs. Fonctions pures.
//
// Le facteur est le rapport (buts + K) / (xG brut + K) : K est un a priori de K xG qui evite qu'un seul but change tout. Il ne
// corrige que les tirs positionnes de NOTRE equipe (l'adversaire n'est pas calibre : son efficacite n'est pas la nôtre).

import { type TirPourXg, xgDuTir } from "./xg";

export const MIN_TIRS = 10;
export const TIRS_PLEIN = 100;
const PRIOR_XG = 3;
const FACTEUR_MIN = 0.7;
const FACTEUR_MAX = 1.3;

export type FiabiliteXg = "faible" | "moyenne" | "bonne";

export interface Calibrage {
  /** Multiplicateur applique au xG des tirs positionnes du club (1 = modele de reference seul). */
  facteur: number;
  /** Tirs positionnes (tir ou coup franc) sur lesquels le facteur est calcule. */
  tirs: number;
  buts: number;
  /** xG de ces tirs avant calibrage. */
  xgBrut: number;
  fiabilite: FiabiliteXg;
}

const estTirPositionne = (t: TirPourXg): boolean => (t.type === "tir" || t.type === "coup_franc") && t.posX != null && t.posY != null;

/** Le calibrage d'une liste de tirs du club ; `estBut` dit si un tir a ete marque. */
export function calibrageDesTirs(tirs: readonly (TirPourXg & { resultat?: string | null })[]): Calibrage {
  const utiles = tirs.filter(estTirPositionne);
  const xgBrut = +utiles.reduce((s, t) => s + xgDuTir({ ...t, calibrage: null }), 0).toFixed(2);
  const buts = utiles.filter((t) => t.resultat === "but").length;
  const n = utiles.length;
  const fiabilite: FiabiliteXg = n < 30 ? "faible" : n < TIRS_PLEIN ? "moyenne" : "bonne";
  if (n < MIN_TIRS) return { facteur: 1, tirs: n, buts, xgBrut, fiabilite };
  const poids = Math.min(1, n / TIRS_PLEIN);
  const rapport = (buts + PRIOR_XG) / (xgBrut + PRIOR_XG);
  const facteur = Math.min(FACTEUR_MAX, Math.max(FACTEUR_MIN, 1 + poids * (rapport - 1)));
  return { facteur: +facteur.toFixed(3), tirs: n, buts, xgBrut, fiabilite };
}

/** Les evenements d'un match avec le facteur du club sur les tirs de NOTRE cote (l'autre cote garde le modele de reference). */
export function avecCalibrage<E extends { cote: string }>(
  evenements: readonly E[],
  coteNous: string,
  facteur: number,
): (E & { calibrage: number })[] {
  return evenements.map((e) => ({ ...e, calibrage: e.cote === coteNous ? facteur : 1 }));
}
