// src/features/analyse/components/PastilleSens.tsx
//
// Petite pastille "fleche + libelle" pour un sens de tendance. `inverse` pour les
// grandeurs brutes ou monter est mauvais (cartons, rotation) ; le sens de l'attaque et de
// la defense, lui, est deja "vers le mieux" (moins de buts encaisses = hausse).
// `fleche` force la direction de la fleche quand elle doit suivre un ecart chiffre.

import { Minus, TrendingDown, TrendingUp } from "lucide-react";

import type { SensTendance } from "@/features/analyse/lib/analyse-types";
import { LIBELLE_SENS, tonDuSens } from "@/features/analyse/lib/tendances-format";

const TON = {
  positif: "text-win",
  negatif: "text-loss",
  neutre: "text-muted",
} as const;

export function PastilleSens({
  sens, inverse = false, libelle, fleche, className = "",
}: { sens: SensTendance; inverse?: boolean; libelle?: string; fleche?: "haut" | "bas" | "plat"; className?: string }) {
  const direction = fleche ?? (sens === "hausse" ? "haut" : sens === "baisse" ? "bas" : "plat");
  const Icone = direction === "haut" ? TrendingUp : direction === "bas" ? TrendingDown : Minus;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-medium ${TON[tonDuSens(sens, inverse)]} ${className}`}>
      <Icone size={14} aria-hidden />
      {libelle ?? LIBELLE_SENS[sens]}
    </span>
  );
}
