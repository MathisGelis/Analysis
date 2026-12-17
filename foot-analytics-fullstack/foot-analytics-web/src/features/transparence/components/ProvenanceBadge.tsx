// src/features/transparence/components/ProvenanceBadge.tsx
//
// Petite pastille qui dit d'ou vient un chiffre : officiel (feuilles de match), saisi (staff) ou estimation (calcul).

import { DETAIL_PROVENANCE, LIBELLE_PROVENANCE, type Provenance } from "../lib/scores";

export function ProvenanceBadge({ provenance, className = "" }: { provenance: Provenance; className?: string }) {
  return (
    <span className={`badge ${className}`} title={DETAIL_PROVENANCE[provenance]} data-testid={`provenance-${provenance}`}>
      {LIBELLE_PROVENANCE[provenance]}
    </span>
  );
}
