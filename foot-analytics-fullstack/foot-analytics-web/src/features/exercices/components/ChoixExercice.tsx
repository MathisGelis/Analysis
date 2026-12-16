"use client";
// src/features/exercices/components/ChoixExercice.tsx
//
// Fenetre « Ajouter un exercice » : la bibliotheque du club, avec recherche, pour en placer un dans une seance.

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { Modal } from "@/shared/ui/Modal";

import type { Exercice, FamilleThemes } from "../lib/exercice-types";
import { correspond, FILTRES_VIDES, nomsDesThemes } from "../lib/filtres";
import { compterMateriel, texteMateriel } from "../lib/materiel";
import { niveauIntensite } from "../lib/niveaux";
import { SchemaTerrain } from "./SchemaTerrain";

interface Props {
  open: boolean;
  onClose: () => void;
  titre: string;
  exercices: readonly Exercice[];
  familles: readonly FamilleThemes[];
  onChoisir: (e: Exercice) => void;
}

export function ChoixExercice({ open, onClose, titre, exercices, familles, onChoisir }: Props) {
  const [recherche, setRecherche] = useState("");
  const noms = useMemo(() => nomsDesThemes(familles), [familles]);
  const visibles = useMemo(() => exercices.filter((e) => correspond(e, { ...FILTRES_VIDES, recherche }, noms)), [exercices, recherche, noms]);

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-2xl" titre={titre}>
      <div className="flex max-h-[85vh] flex-col gap-3 p-5">
        <h2 className="font-display text-lg font-bold text-ink">{titre}</h2>
        <label className="relative block">
          <span className="sr-only">Rechercher un exercice</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
          <input type="search" className="inp w-full !pl-9" placeholder="Rechercher un exercice, un thème, du matériel" value={recherche} onChange={(e) => setRecherche(e.target.value)} autoFocus />
        </label>
        <ul className="-mx-1 min-h-0 flex-1 space-y-2 overflow-y-auto px-1" aria-label="Exercices de la bibliothèque">
          {visibles.length === 0 && <li className="p-4 text-center text-sm text-muted">Aucun exercice ne correspond à cette recherche.</li>}
          {visibles.map((e) => (
            <li key={e.id} className="grid grid-cols-[84px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-line bg-panel2 p-2">
              <SchemaTerrain elements={e.schema} className="block h-auto w-full rounded-lg" label="" />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-ink">{e.nom}</div>
                <div className="flex flex-wrap gap-x-3 text-xs text-muted">
                  <span>{e.dureeMin} min</span><span>{niveauIntensite(e.rpe).libelle}</span><span>{e.nbJoueurs} joueurs</span>
                </div>
                <div className="truncate text-xs text-faint">{texteMateriel(compterMateriel(e.schema), e.materielManuel) || "Aucun matériel"}</div>
              </div>
              <button type="button" className="btn btn-primary !min-h-9 !px-3 text-xs" onClick={() => onChoisir(e)}>Ajouter</button>
            </li>
          ))}
        </ul>
        <div className="flex justify-end"><button type="button" className="btn" onClick={onClose}>Fermer</button></div>
      </div>
    </Modal>
  );
}
