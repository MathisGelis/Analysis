// src/shared/ui/AvertissementSante.tsx
//
// Sous un champ de texte libre : « pas d'information de sante ici ». Si le texte semble en contenir (mots medicaux evidents), la
// mention devient un avertissement qui renvoie au suivi des blessures. Jamais bloquant.

import { HeartPulse } from "lucide-react";

import { motsDeSante } from "@/shared/lib/sante-texte";

export function AvertissementSante({ texte, className = "" }: { texte?: string | null; className?: string }) {
  const mots = motsDeSante(texte);
  if (mots.length === 0) {
    return (
      <p className={`flex items-start gap-1.5 text-[11px] text-faint ${className}`} data-testid="mention-sante">
        <HeartPulse size={12} className="mt-px shrink-0" aria-hidden />
        <span>Aucune information de santé ici : une blessure se déclare dans le suivi médical (disponibilité seulement).</span>
      </p>
    );
  }
  return (
    <p role="status" className={`flex items-start gap-1.5 text-[11px] text-amber ${className}`} data-testid="alerte-sante">
      <HeartPulse size={12} className="mt-px shrink-0" aria-hidden />
      <span>
        Ce texte semble contenir une information de santé (« {mots.slice(0, 3).join(" », « ")} »). Retire-la : une blessure se
        déclare dans le suivi médical, sans diagnostic.
      </span>
    </p>
  );
}
