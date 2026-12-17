// src/features/analyse-jeu/xg.ts
//
// xG ESTIME d'un tir : la probabilite qu'il soit marque, d'apres ce que le staff saisit. Avec la position exacte (posX, posY) : un
// modele logistique a deux variables geometriques, la distance au but et l'angle d'ouverture entre les poteaux. Sans elle (tirs
// saisis par zone) : un tableau par zone. Dans les deux cas, les contextes saisis (1 contre 1, rebond...) ajustent la valeur.
// Ce n'est PAS le xG d'un fournisseur de donnees (ni partie du corps, ni position des defenseurs) : une estimation, donnee comme
// telle partout ou elle s'affiche. Fonctions pures.

import { COULOIRS } from "../direct/types";

/** xG de base par zone : [tiers offensif, median, defensif] x [gauche, axe gauche, centre, axe droit, droit]. */
const XG_ZONE: readonly (readonly number[])[] = [
  [0.05, 0.12, 0.18, 0.12, 0.05],
  [0.015, 0.03, 0.04, 0.03, 0.015],
  [0.005, 0.01, 0.015, 0.01, 0.005],
];
/** Quand la zone n'est pas saisie : la valeur moyenne d'un tir. */
const XG_SANS_ZONE = 0.09;
export const XG_PENALTY = 0.76;
const XG_COUP_FRANC = 0.06;

/** Les contextes qui changent la qualite d'une occasion (multiplicateurs, cumulables, le resultat reste borne). */
const FACTEURS_CONTEXTE: Record<string, number> = {
  "1 contre 1": 1.5,
  Rebond: 1.2,
  "Contre-attaque": 1.15,
  "Jeu en profondeur": 1.2,
  "Relance du gardien": 1.1,
  "Frappe de loin": 0.6,
  Centre: 0.85,
  CPA: 0.9,
};

/** Terrain de reference : 105 m x 68 m, but de 7,32 m. */
const LONGUEUR_M = 105;
const LARGEUR_M = 68;
const BUT_M = 7.32;
/** Modele logistique de reference : logit = B0 + B_ANGLE x angle (rad) + B_DIST x distance (m). */
const B0 = -0.6;
const B_ANGLE = 1.9;
const B_DIST = -0.11;
/** Un coup franc direct convertit moins qu'un tir du meme endroit en cours de jeu. */
const FACTEUR_COUP_FRANC_POSITION = 0.7;

/** Distance (m) au centre du but et angle d'ouverture (rad) d'une position saisie. */
export function geometrieTir(posX: number, posY: number): { distance: number; angle: number } {
  const x = (1 - posX) * LONGUEUR_M;
  const y = Math.abs(posY - 0.5) * LARGEUR_M;
  const angle = Math.atan2(BUT_M * x, x * x + y * y - (BUT_M / 2) ** 2);
  return { distance: Math.hypot(x, y), angle: angle < 0 ? angle + Math.PI : angle };
}

/** La probabilite de but d'un tir pris de cette position, avant ajustement par le contexte. */
export function xgDePosition(posX: number, posY: number): number {
  const { distance, angle } = geometrieTir(posX, posY);
  return 1 / (1 + Math.exp(-(B0 + B_ANGLE * angle + B_DIST * distance)));
}

export interface TirPourXg {
  type: string;
  /** Position exacte (0 = son but ... 1 = but adverse ; 0 = gauche ... 1 = droite). */
  posX?: number | null;
  posY?: number | null;
  /** Facteur de calibrage du club (voir calibrage-xg.ts), applique aux tirs positionnes ; absent ou null : modele de reference seul. */
  calibrage?: number | null;
  resultat?: string | null;
  zoneTier?: number | null;
  zoneCouloir?: number | null;
  contextes?: string[] | null;
}

/** Le xG estime d'un tir (0 a 1) ; 0 pour ce qui n'est pas un tir au but. Un tir contre (bloque) vaut moins : il n'a pas atteint le gardien. */
export function xgDuTir(t: TirPourXg): number {
  if (t.type === "penalty") return XG_PENALTY;
  if (t.type !== "tir" && t.type !== "coup_franc") return 0;
  const positionne = t.posX != null && t.posY != null;
  let xg = positionne
    ? xgDePosition(t.posX as number, t.posY as number) * (t.type === "coup_franc" ? FACTEUR_COUP_FRANC_POSITION : 1)
    : t.type === "coup_franc"
      ? XG_COUP_FRANC
      : t.zoneTier != null &&
          t.zoneCouloir != null &&
          t.zoneTier >= 0 &&
          t.zoneTier < XG_ZONE.length &&
          t.zoneCouloir >= 0 &&
          t.zoneCouloir < COULOIRS
        ? XG_ZONE[t.zoneTier][t.zoneCouloir]
        : XG_SANS_ZONE;
  if (positionne && t.calibrage != null) xg *= t.calibrage;
  for (const c of t.contextes ?? []) xg *= FACTEURS_CONTEXTE[c] ?? 1;
  if (t.resultat === "contre") xg *= 0.5;
  return Math.min(0.95, +xg.toFixed(4));
}

/** La somme des xG d'une liste de tirs, a 2 decimales. */
export const xgTotal = (tirs: readonly TirPourXg[]): number => +tirs.reduce((s, t) => s + xgDuTir(t), 0).toFixed(2);
