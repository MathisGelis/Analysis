"use client";
// src/features/shell/components/SuiviNavigation.tsx
//
// Tient la pile des pages visitees dans cet onglet (voir lib/historique.ts), lue par LienRetour. Ne rend rien.

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

import { CLE_HISTORIQUE, empiler } from "../lib/historique";

function Suivi() {
  const chemin = usePathname();
  const recherche = useSearchParams().toString();
  useEffect(() => {
    const url = `${chemin}${recherche ? `?${recherche}` : ""}`;
    try {
      const pile: string[] = JSON.parse(sessionStorage.getItem(CLE_HISTORIQUE) ?? "[]");
      sessionStorage.setItem(CLE_HISTORIQUE, JSON.stringify(empiler(Array.isArray(pile) ? pile : [], url)));
    } catch { /* stockage indisponible : la fleche garde sa page de repli */ }
  }, [chemin, recherche]);
  return null;
}

export function SuiviNavigation() {
  return <Suspense fallback={null}><Suivi /></Suspense>;
}
