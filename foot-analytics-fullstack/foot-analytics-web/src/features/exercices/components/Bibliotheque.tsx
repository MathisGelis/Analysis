"use client";
// src/features/exercices/components/Bibliotheque.tsx
//
// La bibliotheque : recherche, filtres a choix multiples (categories, themes), cartes avec le schema en tete.

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, X } from "lucide-react";

import { teinte } from "../lib/couleurs";
import type { Exercice, FamilleThemes, ReferentielExercices } from "../lib/exercice-types";
import { basculer, basculerFamille, correspond, FILTRES_VIDES, filtresActifs, nomsDesThemes, resumeCategories, type Filtres } from "../lib/filtres";
import { compterMateriel, texteMateriel } from "../lib/materiel";
import { niveauIntensite } from "../lib/niveaux";
import { ChoixThemes } from "./ChoixThemes";
import { OngletsEntrainements } from "./OngletsEntrainements";
import { SchemaTerrain } from "./SchemaTerrain";

const NB_THEMES_CARTE = 3;

function Carte({ e, familleDe, noms }: { e: Exercice; familleDe: Map<string, FamilleThemes>; noms: Map<string, string> }) {
  const niveau = niveauIntensite(e.rpe);
  return (
    <li>
      <Link href={`/entrainements/bibliotheque/${e.id}`} className="panel flex h-full flex-col overflow-hidden transition hover:-translate-y-px hover:border-accent" data-testid="carte-exercice">
        <SchemaTerrain elements={e.schema} className="block h-auto w-full" label={`Schéma : ${e.nom}`} />
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-3.5">
          <h3 className="font-display text-[15px] font-bold leading-snug text-ink">{e.nom}</h3>
          <div className="flex flex-wrap gap-1">
            {e.themes.slice(0, NB_THEMES_CARTE).map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel2 px-2 py-0.5 text-[11px] text-muted">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: teinte(familleDe.get(t)?.id ?? "") }} aria-hidden />{noms.get(t) ?? t}
              </span>
            ))}
            {e.themes.length > NB_THEMES_CARTE && <span className="rounded-full border border-line bg-panel2 px-2 py-0.5 text-[11px] text-muted">+{e.themes.length - NB_THEMES_CARTE}</span>}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            <span><b className="text-ink">{e.dureeMin}</b> min</span>
            <span><b className="text-ink">{e.nbJoueurs}</b> joueurs</span>
            <span className={niveau.classe}>{niveau.libelle}</span>
            <span><b className="tabular-nums text-ink">{e.dureeMin * e.rpe}</b> UA</span>
          </div>
          <p className="line-clamp-2 text-xs text-muted"><span className="text-faint">Matériel : </span>{texteMateriel(compterMateriel(e.schema), e.materielManuel) || "aucun"}</p>
          <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-[11px] text-faint">
            <span className="min-w-0 truncate">{resumeCategories(e.categories)}{e.terrain ? ` · ${e.terrain}` : ""}</span>
            <span className={`badge ${e.exemple ? "badge-amber" : "badge-accent"}`}>{e.exemple ? "Exemple" : (e.auteurNom ?? "Club")}</span>
          </div>
        </div>
      </Link>
    </li>
  );
}

export function Bibliotheque({ exercices, referentiel }: { exercices: Exercice[]; referentiel: ReferentielExercices }) {
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_VIDES);
  const noms = useMemo(() => nomsDesThemes(referentiel.familles), [referentiel]);
  const familleDe = useMemo(() => new Map(referentiel.familles.flatMap((f) => f.sousThemes.map((s) => [s.id, f] as const))), [referentiel]);
  const visibles = useMemo(() => exercices.filter((e) => correspond(e, filtres, noms)), [exercices, filtres, noms]);
  const sansExercice = exercices.length === 0;

  return (
    <div className="space-y-5 fade-up">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="h-section">Exemples fournis et exercices du club</div>
          <h1 className="font-display text-2xl font-bold text-ink">Entraînements</h1>
        </div>
        <Link href="/entrainements/bibliotheque/nouveau" className="btn btn-primary"><Plus size={14} /> Nouvel exercice</Link>
      </header>

      <OngletsEntrainements actif="bibliotheque" />

      <section className="space-y-3" aria-label="Filtres">
        <label className="relative block">
          <span className="sr-only">Rechercher un exercice</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
          <input
            type="search" className="inp w-full !pl-9" placeholder="Rechercher un exercice, un thème, du matériel" value={filtres.recherche}
            onChange={(e) => setFiltres({ ...filtres, recherche: e.target.value })}
          />
        </label>

        <div className="grid gap-2 sm:grid-cols-[96px_minmax(0,1fr)] sm:gap-x-3">
          <span className="h-section pt-1.5">Catégories</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par catégorie">
            <button
              type="button" aria-pressed={filtres.categories.size === 0} onClick={() => setFiltres({ ...filtres, categories: new Set() })}
              className={`min-h-8 rounded-full border px-3 py-1 text-xs font-medium ${filtres.categories.size === 0 ? "border-transparent bg-accent/15 font-semibold text-accent" : "border-line bg-panel2 text-muted hover:border-accent/50"}`}
            >Toutes</button>
            {referentiel.categories.map((c) => {
              const actif = filtres.categories.has(c);
              return (
                <button
                  key={c} type="button" aria-pressed={actif} onClick={() => setFiltres({ ...filtres, categories: basculer(filtres.categories, c) })}
                  className={`min-h-8 rounded-full border px-3 py-1 text-xs font-medium ${actif ? "border-transparent bg-accent/15 font-semibold text-accent" : "border-line bg-panel2 text-muted hover:border-accent/50"}`}
                >{c}</button>
              );
            })}
          </div>
          <span className="h-section pt-1.5">Thèmes</span>
          <ChoixThemes
            familles={referentiel.familles} selection={filtres.themes}
            onBasculer={(id) => setFiltres({ ...filtres, themes: basculer(filtres.themes, id) })}
            onBasculerFamille={(f) => setFiltres({ ...filtres, themes: basculerFamille(filtres.themes, f) })}
          />
        </div>

        {filtresActifs(filtres) && (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Filtres actifs">
            {[...filtres.categories].map((c) => <PuceFiltre key={`c:${c}`} texte={c} onRetirer={() => setFiltres({ ...filtres, categories: basculer(filtres.categories, c) })} />)}
            {[...filtres.themes].map((t) => <PuceFiltre key={`t:${t}`} texte={noms.get(t) ?? t} onRetirer={() => setFiltres({ ...filtres, themes: basculer(filtres.themes, t) })} />)}
            <button type="button" className="btn !min-h-8 !px-3 !py-1 text-xs" onClick={() => setFiltres(FILTRES_VIDES)}>Tout effacer</button>
          </div>
        )}
      </section>

      <p className="text-xs text-muted" aria-live="polite" data-testid="compte-exercices">{visibles.length} {visibles.length > 1 ? "exercices" : "exercice"} sur {exercices.length}</p>

      {sansExercice ? (
        <p className="panel p-6 text-center text-sm text-muted">La bibliothèque est vide. Crée un premier exercice.</p>
      ) : visibles.length === 0 ? (
        <p className="panel p-6 text-center text-sm text-muted">Aucun exercice ne correspond à ces filtres. Retire un thème ou une catégorie.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visibles.map((e) => <Carte key={e.id} e={e} familleDe={familleDe} noms={noms} />)}
        </ul>
      )}

      <p className="max-w-3xl text-xs text-faint">La bibliothèque est commune à tous les coachs du club. Chacun modifie ses exercices et peut dupliquer ceux des autres ou les exemples fournis.</p>
    </div>
  );
}

function PuceFiltre({ texte, onRetirer }: { texte: string; onRetirer: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">
      {texte}
      <button type="button" onClick={onRetirer} aria-label={`Retirer le filtre ${texte}`} className="opacity-70 hover:opacity-100"><X size={12} /></button>
    </span>
  );
}
