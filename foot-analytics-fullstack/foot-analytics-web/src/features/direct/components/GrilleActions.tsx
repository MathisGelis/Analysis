"use client";

// src/features/direct/components/GrilleActions.tsx
//
// Les gros boutons du direct : un appui choisit l'action, la feuille de saisie fait le reste.

import { action } from "../lib/actions";
import { IconeAction } from "./IconeAction";

const BOUTONS = [
  "but", "tir", "arret", "corner", "coup_franc", "penalty", "faute", "hors_jeu", "carton_jaune", "carton_rouge", "remplacement", "blessure",
];

export function GrilleActions({ onChoisir, desactive }: { onChoisir: (actionId: string) => void; desactive: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label="Actions du match">
      {BOUTONS.map((id) => (
        <button key={id} type="button" disabled={desactive} onClick={() => onChoisir(id)}
          className={`btn !h-[76px] min-w-0 flex-col !gap-1.5 !px-1 font-display !text-[15px] font-semibold !leading-tight disabled:opacity-50 sm:!h-[88px] sm:!text-base ${
            id === "but" ? "!border-accent" : ""}`}>
          <span className="flex h-6 items-center"><IconeAction id={id} /></span>
          {action(id).libelle}
        </button>
      ))}
    </div>
  );
}
