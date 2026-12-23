"use client";
// src/features/accueil/components/RepriseAccueil.tsx
//
// Sur le tableau de bord : un accueil commence dans ce navigateur et pas termine se reprend d'un clic.

import Link from "next/link";
import { useEffect, useState } from "react";

import { CLE_ETAPE, DERNIERE, ETAPES, lireEtape } from "@/features/accueil/lib/accueil";
import { useUtilisateur } from "@/features/auth/lib/session-context";

export function RepriseAccueil() {
  const referent = useUtilisateur()?.role === "referent";
  const [etape, setEtape] = useState<number | null>(null);
  useEffect(() => { try { setEtape(lireEtape(localStorage.getItem(CLE_ETAPE))); } catch { /* stockage indisponible */ } }, []);
  if (!referent || etape === null || etape >= DERNIERE) return null;
  return (
    <div className="panel flex flex-wrap items-center gap-x-4 gap-y-3 p-4" data-testid="reprise-accueil">
      <p className="mr-auto text-ink">L'accueil de votre club n'est pas terminé. <span className="text-muted">Prochaine étape : {ETAPES[etape].toLowerCase()}</span></p>
      <Link href="/accueil" className="btn btn-primary min-h-11">Reprendre</Link>
    </div>
  );
}
