"use client";
// src/features/ia/components/ErreursIa.tsx
//
// Les erreurs notees pendant l'entrainement : les compositions les plus ratees (qui n'etait pas prevu, qui l'etait a tort)
// et les joueurs que l'IA n'arrive pas a lire (titulaires surprises, titulaires annonces qui ne jouent pas).

import { pct, texteFauxPositifs, texteManques } from "@/features/ia/lib/ia-format";
import type { ErreurFeuille, JoueurDifficile } from "@/features/ia/lib/ia-types";
import { dateCourteFr, libelleJournee } from "@/features/matchs/lib/matchs-equipe";

export function ErreursIa({ pires, difficiles }: { pires: ErreurFeuille[]; difficiles: JoueurDifficile[] }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section aria-label="Compositions les plus ratées">
        <h3 className="titre-bloc mb-2">Compositions les plus ratées</h3>
        {pires.length === 0 ? <p className="text-sm text-muted">Aucune erreur à signaler.</p> : (
          <ol className="divide-y divide-line">
            {pires.slice(0, 8).map((e) => (
              <li key={`${e.matchId}-${e.equipe}`} className="py-3 text-sm first:pt-0" data-testid="pire-composition">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-semibold text-ink">{e.equipe} <span className="font-normal text-muted">{e.domicile ? "reçoit" : "se déplace chez"} {e.adversaire}</span></span>
                  <span className="font-mono text-xs text-faint">{dateCourteFr(e.date)}{e.journee ? ` · ${libelleJournee(e.journee)}` : ""}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  <span className="font-semibold text-ink">{Math.round(e.onze * 11)} titulaires sur 11</span> bien prédits ({pct(e.onze, 0)}).
                </p>
                <p className="mt-1 text-xs text-muted"><span className="font-semibold text-danger">Pas vus venir :</span> {texteManques(e)}</p>
                {e.fauxPositifs.length > 0 && (
                  <p className="mt-0.5 text-xs text-muted"><span className="font-semibold text-amber">Annoncés à tort :</span> {texteFauxPositifs(e)}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-label="Joueurs difficiles à lire">
        <h3 className="titre-bloc mb-2">Joueurs difficiles à lire</h3>
        {difficiles.length === 0 ? <p className="text-sm text-muted">Pas assez de matchs pour isoler des joueurs difficiles à lire.</p> : (
          <>
            <ul className="divide-y divide-line">
              {difficiles.map((j) => (
                <li key={`${j.equipe}-${j.nom}`} className="flex items-baseline justify-between gap-3 py-2.5 text-sm first:pt-0" data-testid="joueur-difficile">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{j.nom}</span>
                    <span className="block truncate text-xs text-faint">{j.equipe}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted">
                    <span className="block">annoncé à {pct(j.probaMoyenne, 0)} en moyenne</span>
                    <span className="block">titulaire {j.titularisations} fois sur {j.matchs}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-faint">Des joueurs en rotation : ni titulaires sûrs, ni remplaçants sûrs. Aucun indice de l'historique ne permet de deviner leur place.</p>
          </>
        )}
      </section>
    </div>
  );
}
