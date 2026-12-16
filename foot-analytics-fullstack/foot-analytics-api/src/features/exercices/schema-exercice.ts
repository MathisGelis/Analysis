// src/features/exercices/schema-exercice.ts
//
// The diagram of an exercise: a list of elements placed on a 400 x 260 pitch (players, cones, goals, ball, arrows...).
// Pure functions: the types and the validation of what a client sends. The equipment list is computed by the front from
// the same elements (nothing derived is stored).

import { BadRequestException } from "@nestjs/common";

export const LARGEUR_TERRAIN = 400;
export const HAUTEUR_TERRAIN = 260;
export const MAX_ELEMENTS = 120;

export const COULEURS_JOUEUR = ["bleu", "jaune", "rouge", "vert", "blanc", "noir"] as const;
export const ANGLES = [0, 45, 90, 135] as const;

const OBJETS_SIMPLES = ["plot", "jalon", "cerceau", "mannequin", "ballon"] as const;
const OBJETS_ORIENTES = ["but", "minibut", "echelle"] as const;
const FLECHES = ["passe", "course"] as const;

export type ElementSchema =
  | { t: "joueur"; x: number; y: number; couleur: (typeof COULEURS_JOUEUR)[number] }
  | { t: (typeof OBJETS_SIMPLES)[number]; x: number; y: number }
  | { t: (typeof OBJETS_ORIENTES)[number]; x: number; y: number; angle: (typeof ANGLES)[number] }
  | { t: (typeof FLECHES)[number]; x: number; y: number; x2: number; y2: number };

const nombre = (v: unknown, max: number): number => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max)
    throw new BadRequestException("Schéma invalide : coordonnée hors du terrain.");
  return Math.round(v);
};

/** Checks and normalises a diagram sent by a client. Throws 400 on anything outside the model (extra keys are dropped). */
export function validerSchema(brut: unknown): ElementSchema[] {
  if (brut == null) return [];
  if (!Array.isArray(brut)) throw new BadRequestException("Schéma invalide : une liste d'éléments est attendue.");
  if (brut.length > MAX_ELEMENTS) throw new BadRequestException(`Schéma trop chargé : ${MAX_ELEMENTS} éléments au maximum.`);
  return brut.map((e): ElementSchema => {
    if (!e || typeof e !== "object") throw new BadRequestException("Schéma invalide : élément illisible.");
    const o = e as Record<string, unknown>;
    const t = o.t;
    const x = nombre(o.x, LARGEUR_TERRAIN);
    const y = nombre(o.y, HAUTEUR_TERRAIN);
    if (t === "joueur") {
      if (!COULEURS_JOUEUR.includes(o.couleur as never)) throw new BadRequestException("Schéma invalide : couleur de joueur inconnue.");
      return { t, x, y, couleur: o.couleur as (typeof COULEURS_JOUEUR)[number] };
    }
    if ((OBJETS_SIMPLES as readonly unknown[]).includes(t)) return { t: t as (typeof OBJETS_SIMPLES)[number], x, y };
    if ((OBJETS_ORIENTES as readonly unknown[]).includes(t)) {
      const angle = o.angle ?? 0;
      if (!ANGLES.includes(angle as never)) throw new BadRequestException("Schéma invalide : orientation inconnue.");
      return { t: t as (typeof OBJETS_ORIENTES)[number], x, y, angle: angle as (typeof ANGLES)[number] };
    }
    if ((FLECHES as readonly unknown[]).includes(t)) {
      return { t: t as (typeof FLECHES)[number], x, y, x2: nombre(o.x2, LARGEUR_TERRAIN), y2: nombre(o.y2, HAUTEUR_TERRAIN) };
    }
    throw new BadRequestException("Schéma invalide : type d'élément inconnu.");
  });
}
