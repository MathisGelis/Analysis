// src/features/exercices/lib/edition-schema.ts
//
// Operations pures de l'editeur de schema : chaque fonction rend une NOUVELLE liste (l'historique d'annulation garde les
// anciennes). Coordonnees dans le repere du terrain (400 x 260).

import { HAUTEUR_TERRAIN, LARGEUR_TERRAIN, type Angle, type CouleurJoueur, type ElementSchema, type Fleche, type TypeElement } from "./exercice-types";

export const MAX_ELEMENTS = 120;

export const ANGLES: { angle: Angle; nom: string }[] = [
  { angle: 0, nom: "Horizontal" },
  { angle: 90, nom: "Vertical" },
  { angle: 45, nom: "Diagonale descendante" },
  { angle: 135, nom: "Diagonale montante" },
];

const borner = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
export const bornerX = (x: number) => borner(x, LARGEUR_TERRAIN);
export const bornerY = (y: number) => borner(y, HAUTEUR_TERRAIN);

export const estFleche = (e: ElementSchema): e is Extract<ElementSchema, { t: Fleche }> => e.t === "passe" || e.t === "course";
export const estOriente = (t: TypeElement): boolean => t === "but" || t === "minibut" || t === "echelle";

export interface OptionsPose {
  couleur: CouleurJoueur;
  angle: Angle;
}

/** Un nouvel element de ce type a cette position (null pour une fleche, qui demande deux points). */
export function nouvelElement(t: Exclude<TypeElement, Fleche>, x: number, y: number, o: OptionsPose): ElementSchema {
  const px = bornerX(x);
  const py = bornerY(y);
  if (t === "joueur") return { t, x: px, y: py, couleur: o.couleur };
  if (t === "but" || t === "minibut" || t === "echelle") return { t, x: px, y: py, angle: o.angle };
  return { t, x: px, y: py };
}

export function nouvelleFleche(t: Fleche, de: [number, number], vers: [number, number]): ElementSchema {
  return { t, x: bornerX(de[0]), y: bornerY(de[1]), x2: bornerX(vers[0]), y2: bornerY(vers[1]) };
}

export function ajouter(liste: readonly ElementSchema[], e: ElementSchema): ElementSchema[] {
  return liste.length >= MAX_ELEMENTS ? [...liste] : [...liste, e];
}

export function retirer(liste: readonly ElementSchema[], index: number): ElementSchema[] {
  return liste.filter((_, i) => i !== index);
}

/** Deplace un element de (dx, dy) ; une fleche se deplace en entier. Reste dans le terrain. */
export function deplacer(e: ElementSchema, dx: number, dy: number): ElementSchema {
  if (estFleche(e)) {
    // La fleche entiere reste dans le terrain : on limite le decalage a ce que ses deux extremites supportent.
    const minX = Math.min(e.x, e.x2), maxX = Math.max(e.x, e.x2), minY = Math.min(e.y, e.y2), maxY = Math.max(e.y, e.y2);
    const ddx = Math.max(-minX, Math.min(LARGEUR_TERRAIN - maxX, dx));
    const ddy = Math.max(-minY, Math.min(HAUTEUR_TERRAIN - maxY, dy));
    return { ...e, x: Math.round(e.x + ddx), y: Math.round(e.y + ddy), x2: Math.round(e.x2 + ddx), y2: Math.round(e.y2 + ddy) };
  }
  return { ...e, x: bornerX(e.x + dx), y: bornerY(e.y + dy) };
}

export function recolorer(liste: readonly ElementSchema[], index: number, couleur: CouleurJoueur): ElementSchema[] {
  return liste.map((e, i) => (i === index && e.t === "joueur" ? { ...e, couleur } : e));
}

export function orienter(liste: readonly ElementSchema[], index: number, angle: Angle): ElementSchema[] {
  return liste.map((e, i) => (i === index && (e.t === "but" || e.t === "minibut" || e.t === "echelle") ? { ...e, angle } : e));
}

/** Remplace l'element `index` (utilise pendant un glissement). */
export function remplacer(liste: readonly ElementSchema[], index: number, e: ElementSchema): ElementSchema[] {
  return liste.map((x, i) => (i === index ? e : x));
}
