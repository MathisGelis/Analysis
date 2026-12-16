// src/features/exercices/lib/exercice-types.ts
//
// Types de la bibliotheque d'exercices. Les formes viennent du contrat OpenAPI (api-schema.ts) ; seul le schema
// (la liste d'elements du terrain), decrit en texte libre par le contrat, est precise ici.

import type { components } from "@/shared/lib/api-schema";

export const LARGEUR_TERRAIN = 400;
export const HAUTEUR_TERRAIN = 260;

export type CouleurJoueur = "bleu" | "jaune" | "rouge" | "vert" | "blanc" | "noir";
export type Angle = 0 | 45 | 90 | 135;
export type ObjetSimple = "plot" | "jalon" | "cerceau" | "mannequin" | "ballon";
export type ObjetOriente = "but" | "minibut" | "echelle";
export type Fleche = "passe" | "course";

export type ElementSchema =
  | { t: "joueur"; x: number; y: number; couleur: CouleurJoueur }
  | { t: ObjetSimple; x: number; y: number }
  | { t: ObjetOriente; x: number; y: number; angle: Angle }
  | { t: Fleche; x: number; y: number; x2: number; y2: number };

export type TypeElement = ElementSchema["t"];

type ExerciceApi = components["schemas"]["ExerciceDto"];
export type Exercice = Omit<ExerciceApi, "schema"> & { schema: ElementSchema[] };
// Le contrat liste les valeurs permises (themes, categories, terrains) : le front les recoit du referentiel, il les type en texte.
export type EnregistrerExercice = Omit<components["schemas"]["EnregistrerExerciceDto"], "schema" | "themes" | "categories" | "terrain"> & {
  schema: ElementSchema[];
  themes: string[];
  categories: string[];
  terrain?: string;
};
export type ReferentielExercices = components["schemas"]["ReferentielExercicesDto"];
export type FamilleThemes = components["schemas"]["FamilleThemesDto"];
