"use client";
// src/features/exercices/components/ChoixThemes.tsx
//
// Choix des themes par famille, partage par les filtres de la bibliotheque et la fiche d'un exercice : une pastille par
// famille (avec le nombre de themes coches) ; un clic ouvre la liste de ses themes precis. Plusieurs themes possibles.

import { useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import type { FamilleThemes } from "../lib/exercice-types";
import { teinte } from "../lib/couleurs";

interface Props {
  familles: readonly FamilleThemes[];
  selection: ReadonlySet<string>;
  onBasculer: (themeId: string) => void;
  onBasculerFamille: (famille: FamilleThemes) => void;
  /** Montre sous la liste les themes coches, chacun avec sa croix (fiche d'un exercice). */
  montrerChoix?: boolean;
  /** Vrai : liste figee (exercice en lecture seule). */
  lectureSeule?: boolean;
}

function Pastille({ actif, children, ...rest }: { actif: boolean; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" aria-pressed={rest["aria-expanded"] === undefined ? actif : undefined} {...rest}
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
        actif ? "border-transparent bg-accent/15 font-semibold text-accent" : "border-line bg-panel2 text-muted hover:border-accent/50"
      } disabled:cursor-default disabled:opacity-70`}
    >
      {children}
    </button>
  );
}

export function ChoixThemes({ familles, selection, onBasculer, onBasculerFamille, montrerChoix = false, lectureSeule = false }: Props) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const famille = familles.find((f) => f.id === ouverte) ?? null;
  const noms = new Map(familles.flatMap((f) => f.sousThemes.map((s) => [s.id, { nom: s.nom, famille: f.id }] as const)));
  const coches = [...selection].filter((id) => noms.has(id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Familles de thèmes">
        {familles.map((f) => {
          const n = f.sousThemes.filter((s) => selection.has(s.id)).length;
          const ouvert = ouverte === f.id;
          return (
            <Pastille key={f.id} actif={n > 0} aria-expanded={ouvert} onClick={() => setOuverte(ouvert ? null : f.id)}>
              <span className="h-2 w-2 rounded-full" style={{ background: teinte(f.id) }} aria-hidden />
              {f.nom}
              {n > 0 && <span className="rounded-full bg-accentstrong px-1.5 text-[10px] font-bold leading-4 text-white">{n}</span>}
              {ouvert ? <ChevronUp size={12} aria-hidden /> : <ChevronDown size={12} aria-hidden />}
            </Pastille>
          );
        })}
      </div>

      {famille && (
        <div className="panel space-y-2.5 p-3" role="group" aria-label={`Thèmes : ${famille.nom}`}>
          <div className="flex items-center justify-between gap-2">
            <b className="font-display text-sm text-ink">{famille.nom}</b>
            {!lectureSeule && (
              <button type="button" className="btn !min-h-8 !px-3 !py-1 text-xs" onClick={() => onBasculerFamille(famille)}>
                {famille.sousThemes.every((s) => selection.has(s.id)) ? "Tout désélectionner" : "Tout sélectionner"}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {famille.sousThemes.map((s) => (
              <Pastille key={s.id} actif={selection.has(s.id)} disabled={lectureSeule} onClick={() => onBasculer(s.id)}>{s.nom}</Pastille>
            ))}
          </div>
        </div>
      )}

      {montrerChoix && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="themes-choisis">
          {coches.length === 0 && <span className="text-xs text-faint">Aucun thème choisi : ouvre une famille et coches-en au moins un.</span>}
          {coches.map((id) => {
            const t = noms.get(id)!;
            return (
              <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">
                <span className="h-2 w-2 rounded-full" style={{ background: teinte(t.famille) }} aria-hidden />
                {t.nom}
                {!lectureSeule && (
                  <button type="button" onClick={() => onBasculer(id)} aria-label={`Retirer le thème ${t.nom}`} className="opacity-70 hover:opacity-100"><X size={12} /></button>
                )}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
