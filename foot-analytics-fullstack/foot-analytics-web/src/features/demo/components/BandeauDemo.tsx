// Bandeau d'avertissement pour les pages alimentees par des donnees de DEMONSTRATION (jeu d'exemple embarque) et non par
// les feuilles importees : evite qu'un staff prenne ces chiffres pour une analyse de son equipe.

import { FlaskConical } from "lucide-react";

export function BandeauDemo({ children }: { children?: React.ReactNode }) {
  return (
    <div role="note"
      className="panel-inset p-3 flex items-start gap-3 border-l-2 border-amber text-xs text-muted">
      <FlaskConical size={16} className="text-amber shrink-0 mt-0.5"/>
      <p>
        <strong className="text-ink">Données de démonstration.</strong>{" "}
        {children ?? "Cette page utilise un jeu d'exemple embarqué, pas vos feuilles de match : les chiffres ne concernent ni votre équipe ni la saison choisie."}
      </p>
    </div>
  );
}
