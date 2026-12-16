"use client";
// src/features/exercices/components/SeanceCarte.tsx
//
// Une seance de la semaine. Repliee : un apercu (heure, objectif, vignettes, duree, charge, intensite, themes, materiel).
// Depliee : le deroule heure par heure, l'objectif a modifier, l'ordre des exercices, le materiel a sortir.

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Copy, Plus, Trash2, X } from "lucide-react";

import { Select } from "@/shared/ui/Select";
import { TimePicker24 } from "@/shared/ui/TimePicker24";

import { teinte } from "../lib/couleurs";
import type { Exercice, FamilleThemes } from "../lib/exercice-types";
import { texteMateriel } from "../lib/materiel";
import { niveauIntensite } from "../lib/niveaux";
import { dureeTexte, JOURS_LONGS, numeroDuJour, resumerSeance, type SeancePlanifiee } from "../lib/semaine";
import { ListeMateriel } from "./MaterielPanneau";
import { SchemaTerrain } from "./SchemaTerrain";

const DUREES = [45, 60, 75, 90, 105, 120, 150];

interface Props {
  seance: SeancePlanifiee;
  jourIndex: number;
  exercices: ReadonlyMap<string, Exercice>;
  familles: readonly FamilleThemes[];
  ouverte: boolean;
  onBasculer: () => void;
  onChanger: (patch: { heure?: string; dureePrevueMin?: number; objectif?: string; blocs?: { exerciceId: string }[]; simultane?: boolean }) => void;
  onAjouter: () => void;
  onSupprimer: () => void;
}

export function SeanceCarte({ seance, jourIndex, exercices, familles, ouverte, onBasculer, onChanger, onAjouter, onSupprimer }: Props) {
  const r = resumerSeance(seance, exercices, familles);
  const [objectif, setObjectif] = useState(seance.objectif ?? "");
  const [copie, setCopie] = useState(false);
  const depasse = r.reste < 0;
  const max = Math.max(seance.dureePrevueMin, r.dureeExercices);
  const jour = `${JOURS_LONGS[jourIndex]} ${numeroDuJour(seance.date)}`;
  const titre = `${jour} · ${seance.objectif || "Entraînement"}`;

  const deplacer = (i: number, vers: number) => {
    const blocs = [...seance.blocs];
    const [b] = blocs.splice(i, 1);
    blocs.splice(vers, 0, b);
    onChanger({ blocs });
  };
  const copier = async () => {
    const texte = `${titre} : ${texteMateriel(r.materiel, r.extras)}`;
    try { await navigator.clipboard.writeText(texte); setCopie(true); setTimeout(() => setCopie(false), 1800); } catch { /* presse-papiers refuse : la liste reste affichee, rien a copier */ }
  };

  const barre = (
    <span className="flex h-2 overflow-hidden rounded bg-panel2" aria-hidden>
      {r.etapes.map((e) => e.exercice && <i key={e.index} className="block h-full" style={{ width: `${(e.exercice.dureeMin / max) * 100}%`, background: teinte(familleId(e.exercice, familles)) }} />)}
    </span>
  );

  return (
    <article className="panel space-y-3 p-4" data-testid="seance-planifiee" aria-label={titre}>
      <button type="button" onClick={onBasculer} aria-expanded={ouverte} className="grid w-full gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4">
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className={`grid h-6 w-6 place-items-center rounded-md border border-line bg-panel2 text-muted transition ${ouverte ? "rotate-90" : ""}`} aria-hidden><ChevronRight size={13} /></span>
            <span className="min-w-0 truncate font-display text-base font-bold text-ink">{jour}<span className={`font-semibold ${seance.objectif ? "text-ink" : "text-faint"}`}> · {seance.objectif || "Objectif à définir"}</span></span>
          </span>
          <span className="font-mono text-sm tabular-nums text-muted">{seance.heure} – {r.fin} · {seance.dureePrevueMin} min prévues</span>
        </span>
        {!ouverte && (
          <span className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-x-4">
            <span className="flex gap-1">
              {r.etapes.slice(0, 4).map((e) => e.exercice && <SchemaTerrain key={e.index} elements={e.exercice.schema} className="block h-[34px] w-[52px] rounded-md" label="" />)}
              {seance.blocs.length === 0 && <span className="text-xs text-faint">Aucun exercice</span>}
            </span>
            <span className="grid min-w-0 gap-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span><b className="text-ink">{seance.blocs.length}</b> exercice{seance.blocs.length > 1 ? "s" : ""}</span>
                <span><b className="text-ink">{r.dureeExercices}</b> min</span>
                <span><b className="tabular-nums text-ink">{r.charge}</b> UA</span>
                {r.intensiteMax && <span className={r.intensiteMax.classe}>{r.intensiteMax.libelle}</span>}
              </span>
              {r.familles.length > 0 && (
                <span className="flex flex-wrap gap-x-3 text-xs text-muted">
                  {r.familles.slice(0, 3).map((f) => <span key={f.id} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: teinte(f.id) }} />{f.nom}</span>)}
                </span>
              )}
            </span>
            <span className="sm:col-span-2">{barre}</span>
            {(Object.keys(r.materiel).length > 0 || r.extras.length > 0) && <span className="truncate text-xs text-faint sm:col-span-2">À sortir : {texteMateriel(r.materiel, r.extras)}</span>}
          </span>
        )}
      </button>

      {ouverte && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint">Objectif de la séance</span>
              <input
                className="inp w-full" value={objectif} maxLength={200} placeholder="Thème de la séance (ex. sortie de balle)"
                onChange={(e) => setObjectif(e.target.value)} onBlur={() => { if (objectif.trim() !== (seance.objectif ?? "")) onChanger({ objectif: objectif.trim() }); }}
              />
            </label>
            <div>
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint">Début</span>
              <TimePicker24 value={seance.heure} onChange={(heure) => onChanger({ heure })} ariaLabel="Heure de début" />
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint">Durée prévue</span>
              <Select
                valeur={String(seance.dureePrevueMin)} onChange={(v) => onChanger({ dureePrevueMin: Number(v) })} ariaLabel="Durée prévue" className="select-fm"
                options={[...new Set([...DUREES, seance.dureePrevueMin])].sort((a, b) => a - b).map((d) => ({ valeur: String(d), libelle: dureeTexte(d) }))}
              />
            </div>
          </div>

          <div role="img" aria-label="Répartition du temps de la séance" className="flex h-6 overflow-hidden rounded-lg border border-line bg-panel2">
            {r.etapes.map((e) => e.exercice && (
              <span key={e.index} className="grid place-items-center overflow-hidden whitespace-nowrap border-r-2 border-panel text-[11px] font-semibold text-white" style={{ flex: `0 0 ${(e.exercice.dureeMin / max) * 100}%`, background: teinte(familleId(e.exercice, familles)) }} title={`${e.exercice.nom} · ${e.exercice.dureeMin} min`}>
                {e.exercice.dureeMin >= 12 ? `${e.exercice.dureeMin} min` : ""}
              </span>
            ))}
            {!depasse && <span className="grid flex-1 place-items-center text-[11px] text-faint" style={{ backgroundImage: "repeating-linear-gradient(135deg, transparent 0 6px, rgb(var(--line)) 6px 8px)" }}>{r.reste >= 12 ? `${r.reste} min libres` : ""}</span>}
          </div>
          {depasse && <p role="alert" className="-mt-1 text-xs text-danger">Le programme dépasse la séance de {-r.reste} min.</p>}
          {!depasse && seance.blocs.length === 0 && <p className="-mt-1 text-xs text-muted">Séance vide : ajoute un exercice depuis la bibliothèque.</p>}

          <ol className="space-y-1.5">
            {r.etapes.map((e) => {
              const x = e.exercice;
              const niveau = x ? niveauIntensite(x.rpe) : null;
              return (
                <li key={`${e.index}-${e.exerciceId}`} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl border border-line bg-panel2 p-2 sm:grid-cols-[52px_60px_minmax(0,1fr)_auto]">
                  <span className="text-center font-mono text-xs leading-tight text-muted"><span className="block font-semibold">{e.debut}</span><span className="text-faint">{x ? `${x.dureeMin} min` : ""}</span></span>
                  {x ? <SchemaTerrain elements={x.schema} className="hidden h-[39px] w-[60px] rounded-md sm:block" label="" /> : <span className="hidden sm:block" />}
                  <span className="min-w-0">
                    {x ? (
                      <>
                        <span className="block truncate font-semibold text-ink">{x.nom}</span>
                        <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: teinte(familleId(x, familles)) }} />{nomTheme(x, familles)}</span>
                          <span className={niveau!.classe}>{niveau!.libelle}</span><span>{x.nbJoueurs} joueurs</span>
                        </span>
                      </>
                    ) : <span className="text-sm italic text-faint">Exercice supprimé de la bibliothèque</span>}
                  </span>
                  <span className="flex">
                    <button type="button" aria-label={`Monter ${x?.nom ?? "l'exercice"}`} disabled={e.index === 0} onClick={() => deplacer(e.index, e.index - 1)} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-panel3 hover:text-ink disabled:opacity-30"><ArrowUp size={14} /></button>
                    <button type="button" aria-label={`Descendre ${x?.nom ?? "l'exercice"}`} disabled={e.index === seance.blocs.length - 1} onClick={() => deplacer(e.index, e.index + 1)} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-panel3 hover:text-ink disabled:opacity-30"><ArrowDown size={14} /></button>
                    <button type="button" aria-label={`Retirer ${x?.nom ?? "l'exercice"}`} onClick={() => onChanger({ blocs: seance.blocs.filter((_, i) => i !== e.index) })} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-danger/15 hover:text-danger"><X size={14} /></button>
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn !min-h-9 !px-3 text-xs" onClick={onAjouter}><Plus size={13} /> Ajouter un exercice</button>
            <button type="button" className="btn !min-h-9 !px-3 text-xs text-danger" onClick={onSupprimer}><Trash2 size={13} /> Supprimer la séance</button>
          </div>

          <div className="space-y-2.5 border-t border-line pt-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-ink">Matériel à sortir</h3>
              <span className="text-xs text-muted">Charge de la séance : <b className="tabular-nums text-ink">{r.charge}</b> UA</span>
            </div>
            <div data-testid="materiel-seance"><ListeMateriel compte={r.materiel} extras={r.extras} vide="Aucun matériel : la séance est vide." /></div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Select
                valeur={seance.simultane ? "simultane" : "successif"} ariaLabel="Montage des ateliers" className="select-fm"
                onChange={(v) => onChanger({ simultane: v === "simultane" })}
                options={[
                  { valeur: "successif", libelle: "Ateliers montés l'un après l'autre : on réutilise le même matériel" },
                  { valeur: "simultane", libelle: "Ateliers montés en même temps : matériel additionné" },
                ]}
              />
              <button type="button" className="btn !min-h-8 !px-3 text-xs" onClick={copier} disabled={Object.keys(r.materiel).length === 0 && r.extras.length === 0}><Copy size={12} /> {copie ? "Liste copiée" : "Copier la liste"}</button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

function familleId(e: Exercice, familles: readonly FamilleThemes[]): string {
  return familles.find((f) => f.sousThemes.some((s) => s.id === e.themes[0]))?.id ?? "";
}
function nomTheme(e: Exercice, familles: readonly FamilleThemes[]): string {
  const nom = familles.flatMap((f) => f.sousThemes).find((s) => s.id === e.themes[0])?.nom ?? e.themes[0];
  return e.themes.length > 1 ? `${nom} +${e.themes.length - 1}` : nom;
}
