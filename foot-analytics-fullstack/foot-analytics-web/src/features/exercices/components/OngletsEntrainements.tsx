// src/features/exercices/components/OngletsEntrainements.tsx
//
// Les vues de la section Entrainements : la semaine planifiee, la bibliotheque d'exercices et les seances (presences, charge reelle).

import Link from "next/link";

const ONGLETS = [
  { id: "semaine", libelle: "Semaine", href: "/entrainements/semaine" },
  { id: "bibliotheque", libelle: "Bibliothèque", href: "/entrainements/bibliotheque" },
  { id: "seances", libelle: "Séances", href: "/entrainements" },
] as const;

export function OngletsEntrainements({ actif }: { actif: (typeof ONGLETS)[number]["id"] }) {
  return (
    <nav aria-label="Vues des entraînements" className="max-w-full overflow-x-auto">
      <ul className="inline-flex gap-1 rounded-2xl border border-ink/25 bg-panel2 p-1">
        {ONGLETS.map((o) => (
          <li key={o.id}>
            <Link
              href={o.href} aria-current={o.id === actif ? "page" : undefined}
              className={`block whitespace-nowrap rounded-xl px-4 py-1.5 text-sm font-semibold transition ${o.id === actif ? "bg-accentstrong text-white shadow-panel" : "text-ink/80 hover:bg-panel hover:text-ink"}`}
            >
              {o.libelle}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
