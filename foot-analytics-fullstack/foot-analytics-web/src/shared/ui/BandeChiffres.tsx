// src/shared/ui/BandeChiffres.tsx
//
// Quelques chiffres cles dans une seule bande, separes par un filet : un libelle, un grand chiffre, ce qu'il veut dire.

import type { ReactNode } from "react";

export interface Chiffre { label: ReactNode; valeur: ReactNode; note?: ReactNode; /** Attire l'oeil sur un chiffre qui demande une action. */ ton?: "danger" | "amber"; testid?: string }

export function BandeChiffres({ chiffres, className = "", ...reste }: { chiffres: Chiffre[]; className?: string } & Pick<React.HTMLAttributes<HTMLElement>, "aria-label"> & { "data-testid"?: string }) {
  return (
    <section className={`panel overflow-hidden ${className}`} {...reste}>
      {/* Le filet est le fond de la grille, visible dans l'espace d'un pixel : il reste juste quand la bande passe sur deux lignes. */}
      <dl className="flex flex-wrap gap-px bg-line">
        {chiffres.map((c, i) => (
          <div key={i} data-testid={c.testid} className="no-coupure min-w-0 flex-1 basis-[140px] bg-panel px-4 py-4 sm:basis-[150px] sm:px-5">
            <dt className="flex items-center gap-1 text-sm text-muted">{c.label}</dt>
            <dd className="mt-1">
              <span className={`block font-display text-[34px] font-bold leading-[1.15] tabular-nums ${c.ton === "danger" ? "text-danger" : c.ton === "amber" ? "text-amber" : "text-ink"}`}>{c.valeur}</span>
              {c.note && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{c.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
