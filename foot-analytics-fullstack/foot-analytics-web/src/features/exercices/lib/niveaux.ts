// src/features/exercices/lib/niveaux.ts
//
// L'intensite visee (RPE de 1 a 10) dite en mots : leger, modere, intense.

export interface NiveauIntensite {
  id: "leger" | "modere" | "intense";
  libelle: string;
  /** Classes de la pastille (couleurs de l'app). */
  classe: string;
}

export function niveauIntensite(rpe: number): NiveauIntensite {
  if (rpe <= 4) return { id: "leger", libelle: "Léger", classe: "rounded-full bg-win/15 px-2 font-semibold text-win" };
  if (rpe <= 6) return { id: "modere", libelle: "Modéré", classe: "rounded-full bg-amber/15 px-2 font-semibold text-amber" };
  return { id: "intense", libelle: "Intense", classe: "rounded-full bg-danger/15 px-2 font-semibold text-danger" };
}
