// src/features/transparence/components/LegendeScores.tsx
//
// Ligne sous un tableau ou un bloc de chiffres : liste les estimations qui s'y trouvent, chacune avec son bouton
// d'explication, et rappelle que ce sont des aides, pas des vérités.

import { scoreParId } from "../lib/scores";
import { InfoScore } from "./InfoScore";
import { ProvenanceBadge } from "./ProvenanceBadge";

export function LegendeScores({ ids, className = "" }: { ids: string[]; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint ${className}`} data-testid="legende-scores">
      <ProvenanceBadge provenance="estimation" />
      <span>Estimations de l&apos;application, pas des vérités :</span>
      {ids.map((id) => (
        <span key={id} className="inline-flex items-center gap-0.5">
          {scoreParId(id).libelle}
          <InfoScore id={id} />
        </span>
      ))}
    </div>
  );
}
