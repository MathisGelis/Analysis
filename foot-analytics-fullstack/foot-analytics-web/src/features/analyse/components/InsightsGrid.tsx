// src/features/analyse/components/InsightsGrid.tsx
//
// "Ce qu'il faut retenir" : les constats ecrits par le moteur de tendances, les plus
// importants d'abord. Le mot de gauche dit le theme, sa couleur le ton (bon signe / a surveiller / neutre).

import type { Insight } from "@/features/analyse/lib/analyse-types";

const CATEGORIE: Record<Insight["categorie"], string> = {
  forme: "Forme", attaque: "Attaque", defense: "Défense", domicile: "Lieu",
  discipline: "Discipline", effectif: "Effectif", adversaires: "Adversaires",
};

const TON = { positif: "text-win", negatif: "text-loss", neutre: "text-muted" } as const;

export function InsightsGrid({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) return null;
  const tries = [...insights].sort((a, b) => b.importance - a.importance);
  return (
    <ul className="divide-y divide-line">
      {tries.map((i) => (
        <li key={i.id} className="no-coupure grid gap-x-5 gap-y-1 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[92px_minmax(0,1fr)]">
          <span className={`text-sm font-medium leading-6 ${TON[i.ton]}`}>{CATEGORIE[i.categorie]}</span>
          <div className="min-w-0">
            <div className="font-display text-lg font-semibold leading-6 text-ink">{i.titre}</div>
            <p className="mt-0.5 text-sm leading-relaxed text-muted">{i.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
