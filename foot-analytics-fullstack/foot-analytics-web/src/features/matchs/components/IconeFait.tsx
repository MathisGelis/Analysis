// src/features/matchs/components/IconeFait.tsx
//
// Le dessin d'un fait de match : ballon, carton, changement, blessure. Decoratif : le texte est toujours a cote.

import { Plus } from "lucide-react";

import type { EvenementMatch } from "@/shared/lib/types";
import { Ballon, Carton, Changement, type CouleurCarton } from "@/shared/ui/FaitsMatch";

export function IconeFait({ fait }: { fait: EvenementMatch }) {
  switch (fait.type) {
    case "but": return <Ballon />;
    case "carton": return <Carton couleur={(fait.sousType as CouleurCarton) ?? "jaune"} />;
    case "carton_staff": return <Carton couleur={(fait.sousType as CouleurCarton) ?? "jaune"} banc />;
    case "carton_vert": return <Carton couleur="vert" />;
    case "remplacement": return <Changement className="text-muted" />;
    default: return <Plus size={18} strokeWidth={3} className="text-danger" aria-hidden />;
  }
}
