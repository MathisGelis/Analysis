"use client";
// src/features/shell/components/LienRetour.tsx
//
// La fleche « Retour » d'une fiche : elle ramene a la page d'ou l'on vient dans l'onglet (la recherche avec ses criteres,
// l'effectif, le comparateur, le club...), avec la page de repli quand la fiche a ete ouverte directement.

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";

import { CLE_HISTORIQUE, libelleRetour, precedente } from "../lib/historique";

export function LienRetour({ repli, libelle, className = "text-xs text-muted hover:text-ink flex items-center gap-1" }: {
  /** Page de repli (fiche ouverte directement) et son libelle (« à l'effectif »). */
  repli: string; libelle: string; className?: string;
}) {
  const router = useRouter();
  const chemin = usePathname();
  const recherche = useSearchParams().toString();
  const [venue, setVenue] = useState<string | null>(null);

  useEffect(() => {
    try {
      const pile: string[] = JSON.parse(sessionStorage.getItem(CLE_HISTORIQUE) ?? "[]");
      const p = precedente(Array.isArray(pile) ? pile : [], `${chemin}${recherche ? `?${recherche}` : ""}`);
      setVenue(p && libelleRetour(p) ? p : null);
    } catch { setVenue(null); }
  }, [chemin, recherche]);

  const href = venue ?? repli;
  const nom = venue ? libelleRetour(venue)! : libelle;
  return (
    <Link
      href={href}
      className={className}
      data-testid="lien-retour"
      onClick={(e) => {
        // Retour au sens du navigateur (position, criteres) ; clic modifie ou page de repli : lien normal.
        if (!venue || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        router.back();
      }}
    >
      <ArrowLeft size={12} /> Retour {nom}
    </Link>
  );
}
