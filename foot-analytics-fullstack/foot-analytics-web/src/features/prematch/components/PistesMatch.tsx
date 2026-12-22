// src/features/prematch/components/PistesMatch.tsx
//
// "Pistes pour le match" : ce que le staff peut exploiter (atouts) et ce dont il doit se mefier
// (vigilances). Chaque piste cite son chiffre ; le mot de gauche donne le ton.

import type { Piste } from "@/features/prematch/lib/prematch-types";

const TON = { atout: "text-win", vigilance: "text-loss", info: "text-muted" } as const;

/** Libelle de la piste, selon le ton : avant le match (pistes) ou apres (plan contre realise). */
const LIBELLES = {
  prematch: { atout: "À exploiter", vigilance: "Vigilance", info: "À savoir" },
  plan: { atout: "Conforme", vigilance: "À regarder", info: "Constat" },
} as const;

export function PistesMatch({ pistes, variante = "prematch" }: { pistes: Piste[]; variante?: keyof typeof LIBELLES }) {
  if (pistes.length === 0) return null;
  return (
    <ul className="divide-y divide-line">
      {pistes.map((p, i) => (
        <li key={`${i}-${p.titre}`} className="no-coupure grid gap-x-5 gap-y-1 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[92px_minmax(0,1fr)]">
          <span className={`text-sm font-medium leading-6 ${TON[p.ton]}`}>{LIBELLES[variante][p.ton]}</span>
          <div className="min-w-0">
            <div className="font-display text-lg font-semibold leading-6 text-ink">{p.titre}</div>
            <p className="mt-0.5 text-sm leading-relaxed text-muted">{p.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
