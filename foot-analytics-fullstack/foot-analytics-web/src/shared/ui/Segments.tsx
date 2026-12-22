"use client";
// src/shared/ui/Segments.tsx
//
// Choix unique entre quelques vues, toutes visibles : un appui au lieu de deux avec une liste deroulante. Defile sur petit ecran.

export function Segments<T extends string>({ options, valeur, onChange, label, className = "" }: {
  options: readonly { id: T; libelle: string }[]; valeur: T; onChange: (id: T) => void; label: string; className?: string;
}) {
  return (
    <div className={`max-w-full overflow-x-auto ${className}`}>
      <div role="group" aria-label={label} className="inline-flex rounded-xl bg-panel3 p-[3px]">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={o.id === valeur} onClick={() => onChange(o.id)}
            className={`h-9 whitespace-nowrap rounded-lg px-3.5 text-sm transition-colors ${
              o.id === valeur ? "bg-panel text-ink ring-1 ring-line" : "text-muted hover:text-ink"}`}>
            {o.libelle}
          </button>
        ))}
      </div>
    </div>
  );
}
