// src/features/direct/lib/position.ts
//
// La position d'un tir pointee sur le demi-terrain offensif (l'attaque est en haut) : conversion entre le point touche, la position
// normalisee envoyee au serveur (posX : 0 = son but ... 1 = but adverse ; posY : 0 = gauche ... 1 = droite) et la zone derivee (3 tiers
// x 5 couloirs) que gardent les cartes et les anciennes stats. Fonctions pures, sur un terrain de reference de 105 m x 68 m.

export const LONGUEUR_M = 105;
export const LARGEUR_M = 68;
/** Le demi-terrain affiche : de la ligne de but adverse au milieu. */
export const PROFONDEUR_M = LONGUEUR_M / 2;
const BORNE = (v: number) => Math.min(1, Math.max(0, v));

export interface Position { posX: number; posY: number }

/** Un point du demi-terrain (fractions 0..1 de la largeur et de la hauteur affichees, le but en haut) -> position normalisee. */
export function positionDepuisPoint(fx: number, fy: number): Position {
  const metresDuBut = BORNE(fy) * PROFONDEUR_M;
  return { posX: +(1 - metresDuBut / LONGUEUR_M).toFixed(4), posY: +BORNE(fx).toFixed(4) };
}

/** Position normalisee -> point du demi-terrain affiche (fractions 0..1, le but en haut), borne au demi-terrain offensif. */
export function pointDepuisPosition(p: Position): { fx: number; fy: number } {
  return { fx: BORNE(p.posY), fy: BORNE(((1 - p.posX) * LONGUEUR_M) / PROFONDEUR_M) };
}

/** La zone du terrain entier (tiers 0 = offensif ... 2 = defensif, couloir 0 = gauche ... 4 = droit) qui contient la position. */
export function zoneDePosition(p: Position): { tier: number; couloir: number } {
  const tier = p.posX >= 2 / 3 ? 0 : p.posX >= 1 / 3 ? 1 : 2;
  return { tier, couloir: Math.min(4, Math.floor(BORNE(p.posY) * 5)) };
}

/** Le centre d'une zone, pour afficher un tir ancien saisi par zone sur le demi-terrain. */
export function centreDeZone(tier: number, couloir: number): Position {
  return { posX: +(1 - (tier + 0.5) / 3).toFixed(4), posY: +((couloir + 0.5) / 5).toFixed(4) };
}

/** Distance au centre du but, en metres. */
export function distanceAuBut(p: Position): number {
  const x = (1 - p.posX) * LONGUEUR_M;
  const y = Math.abs(p.posY - 0.5) * LARGEUR_M;
  return Math.hypot(x, y);
}

/** Deplace une position d'un pas en metres (flèches du clavier) : dx vers la droite, dy vers le but adverse. */
export function deplacer(p: Position, dxMetres: number, dyMetres: number): Position {
  const x = (1 - p.posX) * LONGUEUR_M - dyMetres;
  const posX = 1 - Math.min(PROFONDEUR_M, Math.max(0, x)) / LONGUEUR_M;
  const posY = BORNE(p.posY + dxMetres / LARGEUR_M);
  return { posX: +posX.toFixed(4), posY: +posY.toFixed(4) };
}
