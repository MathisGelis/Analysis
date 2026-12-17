// src/features/analyse-jeu/lib/xg-affichage.ts
//
// Ce qu'affichent les ecrans du xG : la courbe cumulee d'un match, l'ecart buts - xG, la phrase du calibrage, les tirs places a
// l'echelle. Fonctions pures.

import type { CalibrageXg, TirCarte } from "./jeu-types";

export interface PointXg { minute: number; xg: number; but: boolean }

/** Le xG cumule au fil du match : un point par tir (xG > 0), dans l'ordre des minutes ; part de 0 a la minute 0. */
export function courbeXg(tirs: readonly TirCarte[]): PointXg[] {
  let cumul = 0;
  const points: PointXg[] = [{ minute: 0, xg: 0, but: false }];
  for (const t of [...tirs].filter((x) => x.xg > 0).sort((a, b) => a.minute - b.minute)) {
    cumul = +(cumul + t.xg).toFixed(4);
    points.push({ minute: t.minute, xg: cumul, but: t.resultat === "but" });
  }
  return points;
}

/** Le dernier cumul d'une courbe. */
export const xgFinal = (points: readonly PointXg[]): number => points[points.length - 1]?.xg ?? 0;

/** Une phrase pour le calibrage : « Calibré sur 38 tirs du club (× 0,94), fiabilité moyenne. » */
export function phraseCalibrage(c: CalibrageXg | undefined | null): string {
  if (!c) return "";
  if (c.tirs === 0) return "xG calculé par le modèle de référence : aucun tir placé sur le terrain pour l'instant.";
  const fois = c.facteur.toFixed(2).replace(".", ",");
  if (c.facteur === 1 && c.tirs < 10) return `xG calculé par le modèle de référence : ${c.tirs} tir${c.tirs > 1 ? "s" : ""} placé${c.tirs > 1 ? "s" : ""} sur le terrain, pas assez pour calibrer (10 minimum).`;
  return `xG calibré sur ${c.tirs} tirs placés du club (× ${fois}), fiabilité ${c.fiabilite}.`;
}

/** Les tirs a afficher a l'echelle : ceux qui ont une position et partent du demi-terrain offensif, et le nombre de ceux qui n'en ont pas. */
export function tirsPositionnes(tirs: readonly TirCarte[]): { places: (TirCarte & { posX: number; posY: number })[]; sansPosition: number; loin: number } {
  const places: (TirCarte & { posX: number; posY: number })[] = [];
  let sansPosition = 0, loin = 0;
  for (const t of tirs) {
    if (t.type === "penalty") continue;
    if (t.posX == null || t.posY == null) { sansPosition++; continue; }
    if (t.posX < 0.5) { loin++; continue; }
    places.push(t as TirCarte & { posX: number; posY: number });
  }
  return { places, sansPosition, loin };
}
