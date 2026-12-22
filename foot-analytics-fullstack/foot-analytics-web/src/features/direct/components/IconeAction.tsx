// src/features/direct/components/IconeAction.tsx
//
// Le dessin d'une action du direct, le meme sur le bouton et dans la frise. Decoratif : le texte est toujours a cote.

import { CircleDot, Crosshair, Flag, Hand, LayoutGrid, Plus, Target, TriangleAlert, Waypoints } from "lucide-react";

import { Ballon, Carton, Changement } from "@/shared/ui/FaitsMatch";

export function IconeAction({ id, taille = 20 }: { id: string; taille?: number }) {
  const commun = { size: taille, strokeWidth: 1.75, "aria-hidden": true, className: "shrink-0 text-muted" } as const;
  switch (id) {
    case "but": return <Ballon taille={taille} />;
    case "tir": return <Target {...commun} />;
    case "arret": return <Hand {...commun} />;
    case "corner": return <Flag {...commun} />;
    case "coup_franc": return <Crosshair {...commun} />;
    case "penalty": return <CircleDot {...commun} />;
    case "faute": return <TriangleAlert {...commun} />;
    case "hors_jeu": return <Waypoints {...commun} />;
    case "carton_jaune": return <Carton couleur="jaune" className="!h-5 !w-3.5" />;
    case "carton_rouge": return <Carton couleur="rouge" className="!h-5 !w-3.5" />;
    case "remplacement": return <Changement taille={taille} className="text-muted" />;
    case "systeme": return <LayoutGrid {...commun} />;
    default: return <Plus {...commun} strokeWidth={3} className="shrink-0 text-danger" />;
  }
}
