// src/features/exercices/lib/couleurs.ts
//
// Couleurs de la bibliotheque : une teinte par famille de themes (barre de temps, pastilles), et les chasubles des joueurs.

import type { CouleurJoueur } from "./exercice-types";

/** Variable CSS de la teinte de chaque famille de themes (voir globals.css). */
export const TEINTE_FAMILLE: Record<string, string> = {
  technique: "--ex-technique",
  offensif: "--ex-offensif",
  defensif: "--ex-defensif",
  transitions: "--ex-transitions",
  arretes: "--ex-arretes",
  physique: "--ex-physique",
  gardien: "--ex-gardien",
  seance: "--ex-seance",
};

export const teinte = (familleId: string): string => `rgb(var(${TEINTE_FAMILLE[familleId] ?? "--faint"}))`;

export const COULEURS_JOUEUR: { id: CouleurJoueur; nom: string; hex: string }[] = [
  { id: "bleu", nom: "Bleu", hex: "#3B82F6" },
  { id: "jaune", nom: "Jaune", hex: "#FACC15" },
  { id: "rouge", nom: "Rouge", hex: "#EF4444" },
  { id: "vert", nom: "Vert", hex: "#22C55E" },
  { id: "blanc", nom: "Blanc", hex: "#F8FAFC" },
  { id: "noir", nom: "Noir", hex: "#1F2937" },
];

export const hexJoueur = (c: CouleurJoueur): string => COULEURS_JOUEUR.find((x) => x.id === c)?.hex ?? "#3B82F6";
