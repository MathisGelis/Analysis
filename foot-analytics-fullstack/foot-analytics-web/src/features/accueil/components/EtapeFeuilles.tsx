"use client";
// src/features/accueil/components/EtapeFeuilles.tsx
//
// Etape 1 : toutes les feuilles de la saison d'un coup. Les envois sont ceux de la page Import (une feuille apres l'autre, meme magasin).

import { useImports } from "@/features/fmi/lib/import-context";
import { pluriel } from "@/features/accueil/lib/accueil";

import { EnTete, Pied, type PropsEtape } from "./AccueilClub";

export function EtapeFeuilles({ etat, suivante }: PropsEtape) {
  const { items, busy, enqueue } = useImports();
  const finies = items.filter((i) => i.status === "ok" || i.status === "error").length;
  const aRevoir = items.filter((i) => i.status === "error" || (i.avertissements?.length ?? 0) > 0);
  const ajouter = (liste: FileList | null) => { if (liste?.length) void enqueue(Array.from(liste)); };

  const choisir = (libelle: string, dossier: boolean, principal: boolean) => (
    <label className={`btn min-h-11 cursor-pointer px-5 focus-within:ring-2 focus-within:ring-accent ${principal ? "btn-primary" : ""} ${busy ? "pointer-events-none opacity-60" : ""}`}>
      {libelle}
      <input type="file" accept=".pdf" multiple disabled={busy} className="sr-only" {...(dossier ? ({ webkitdirectory: "", directory: "" } as object) : {})}
        onChange={(e) => { ajouter(e.target.files); e.target.value = ""; }} />
    </label>
  );

  return (
    <>
      <EnTete titre="Commencez par vos feuilles de match">
        Déposez toutes celles de la saison, d'un seul coup. Elles suffisent pour créer votre club, vos équipes et vos joueurs
      </EnTete>

      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy) ajouter(e.dataTransfer.files); }}
        className="rounded-[14px] border-2 border-dashed border-line2 bg-panel px-5 py-10 text-center">
        <p className="font-display text-xl font-semibold text-ink">Glissez vos PDF ici</p>
        <p className="mt-1 text-muted">Les fichiers FMI téléchargés depuis votre espace club</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">{choisir("Choisir des feuilles", false, true)}{choisir("Choisir un dossier", true, false)}</div>
      </div>

      {(items.length > 0 || etat.feuilles > 0) && (
        <section className="panel mt-4 p-5" aria-label="Lecture des feuilles">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="font-display text-xl font-semibold text-ink">
              {busy && items.length > 0 ? "Lecture des feuilles" : `${pluriel(etat.feuilles, "feuille")} ${etat.feuilles > 1 ? "lues" : "lue"}`}
            </h2>
            {busy && items.length > 0 && <span role="status" className="tabular-nums text-muted">{finies} sur {items.length}</span>}
          </div>
          {busy && items.length > 0 && (
            <>
              <div role="progressbar" aria-label="Feuilles lues" aria-valuenow={finies} aria-valuemin={0} aria-valuemax={items.length} className="mt-3 h-2 overflow-hidden rounded bg-panel3">
                <div className="h-full bg-accentstrong transition-[width]" style={{ width: `${(finies / items.length) * 100}%` }} />
              </div>
              <p className="mt-3 text-sm text-muted">Gardez cette page ouverte jusqu'à la fin. Comptez quelques secondes par feuille</p>
            </>
          )}
          {aRevoir.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <h3 className="font-medium text-ink">{pluriel(aRevoir.length, "feuille")} à revoir</h3>
              <ul className="mt-1 max-h-60 overflow-auto">
                {aRevoir.map((i) => (
                  <li key={i.id} className="border-b border-line py-2 last:border-0">
                    <span className="break-words text-ink">{i.name}</span>
                    <span className="block text-sm text-muted">{i.error ?? i.avertissements?.join(" ; ")}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-muted">Vous pourrez les redéposer plus tard, sans créer de doublon</p>
            </div>
          )}
        </section>
      )}

      {!busy && etat.feuilles === 0 && items.some((i) => i.status === "ok") && (
        <p role="status" className="panel mt-4 p-5 text-ink">
          Ces feuilles sont déjà dans l'application, importées par quelqu'un d'autre. Contactez l'administrateur pour qu'il valide votre club,
          puis rechargez cette page
        </p>
      )}

      <Pied suite={suivante} bloque={busy || etat.feuilles === 0} />
    </>
  );
}
