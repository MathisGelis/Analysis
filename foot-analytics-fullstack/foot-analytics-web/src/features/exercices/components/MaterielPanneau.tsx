"use client";
// src/features/exercices/components/MaterielPanneau.tsx
//
// Le materiel d'un exercice : compte depuis le schema, plus ce que le coach ajoute a la main. En lecture seule (sans
// `onExtras`), ne montre que la liste.

import { useState } from "react";
import { Plus, X } from "lucide-react";

import type { ElementSchema } from "../lib/exercice-types";
import { compterMateriel, lignesMateriel, type CompteMateriel } from "../lib/materiel";

export function PuceMateriel({ quantite, texte, onRetirer }: { quantite: number | null; texte: string; onRetirer?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-0.5 text-xs text-ink">
      {quantite !== null && <b className="tabular-nums">{quantite}</b>}
      {/* Un espace reel entre la quantite et le nom : le lecteur d'ecran lit « 1 but », pas « 1but ». */}
      {quantite !== null ? ` ${texte}` : texte}
      {onRetirer && (
        <button type="button" onClick={onRetirer} aria-label={`Retirer ${texte}`} className="text-faint hover:text-danger">
          <X size={12} />
        </button>
      )}
    </span>
  );
}

/** Liste de pastilles d'un materiel deja calcule (une seance, une vignette...). */
export function ListeMateriel({ compte, extras = [], vide = "Aucun matériel." }: { compte: CompteMateriel; extras?: readonly string[]; vide?: string }) {
  const lignes = lignesMateriel(compte, extras);
  if (!lignes.length) return <span className="text-xs text-faint">{vide}</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {lignes.map((l) => <PuceMateriel key={l.cle} quantite={l.quantite} texte={l.texte} />)}
    </span>
  );
}

interface Props {
  schema: readonly ElementSchema[];
  extras: readonly string[];
  onExtras?: (extras: string[]) => void;
}

export function MaterielPanneau({ schema, extras, onExtras }: Props) {
  const [saisie, setSaisie] = useState("");
  const compte = compterMateriel(schema);
  const lignes = lignesMateriel(compte, []);
  const ajouter = () => {
    const v = saisie.trim().slice(0, 60);
    if (!v || !onExtras || extras.includes(v) || extras.length >= 20) return;
    onExtras([...extras, v]);
    setSaisie("");
  };

  return (
    <section className="panel space-y-3 border-accent/40 p-4" aria-label="Matériel nécessaire">
      <div>
        <h2 className="font-display text-sm font-bold text-ink">Matériel nécessaire</h2>
        {onExtras && <p className="mt-1 text-xs text-muted">Calculé depuis le schéma : chaque plot, but, ballon ou joueur placé est compté. Ajoute à la main ce qui n'est pas dessiné.</p>}
      </div>
      <div className="flex flex-wrap gap-1.5" data-testid="materiel-calcule">
        {lignes.length === 0 && extras.length === 0 && <span className="text-xs text-faint">Rien pour l'instant : place des éléments sur le terrain.</span>}
        {lignes.map((l) => <PuceMateriel key={l.cle} quantite={l.quantite} texte={l.texte} />)}
        {extras.map((x) => <PuceMateriel key={`extra:${x}`} quantite={null} texte={x} onRetirer={onExtras ? () => onExtras(extras.filter((y) => y !== x)) : undefined} />)}
      </div>
      {onExtras && (
        <div className="flex gap-2">
          <input
            className="inp min-w-0 flex-1" value={saisie} maxLength={60} placeholder="Ajouter : chronomètre, sifflet, bidons d'eau…"
            aria-label="Ajouter du matériel à la main" onChange={(e) => setSaisie(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ajouter(); } }}
          />
          <button type="button" className="btn" onClick={ajouter} disabled={!saisie.trim()}><Plus size={14} /> Ajouter</button>
        </div>
      )}
    </section>
  );
}
