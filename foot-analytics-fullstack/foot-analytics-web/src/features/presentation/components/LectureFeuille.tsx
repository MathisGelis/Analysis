"use client";
// src/features/presentation/components/LectureFeuille.tsx
//
// Une feuille de match inventee dont chaque partie montre ce que l'application en fait. La feuille reste un papier clair, meme la nuit.

import { useState } from "react";

import { NOTRE_CLUB, ONZE } from "@/features/presentation/lib/exemple";

import { ApercuButs, ApercuCartons, ApercuClassement, ApercuComposition, ApercuMinutes } from "./Apercus";

const PARTIES: { titre: string; contenu: React.ReactNode; effet: string; Vue: () => React.JSX.Element }[] = [
  { titre: "Résultat", contenu: `FC Hautebrise 0, ${NOTRE_CLUB} 2`, effet: "Le score compte dans le classement de la poule", Vue: ApercuClassement },
  {
    titre: "Composition", effet: "Les onze titulaires et leurs numéros donnent une composition sur le terrain", Vue: ApercuComposition,
    contenu: <span className="grid grid-cols-2 gap-x-3">{ONZE.map((j) => <span key={j.numero}>{j.numero} {j.nom.toUpperCase()}</span>)}<span>12 PERRIN</span></span>,
  },
  { titre: "Buts", contenu: "34′ DIALLO (9), 71′ ROUX (10)", effet: "Quand la feuille donne les buteurs, chaque but rejoint la fiche du joueur", Vue: ApercuButs },
  { titre: "Remplacements", contenu: <>64′ BENALI remplace HADDAD<br />84′ PERRIN remplace VIDAL</>, effet: "Les entrées et les sorties donnent le temps de jeu réel", Vue: ApercuMinutes },
  { titre: "Discipline", contenu: "58′ avertissement MOREL (4)", effet: "Les cartons s'ajoutent au suivi de chaque joueur", Vue: ApercuCartons },
];

export function LectureFeuille() {
  const [choix, setChoix] = useState(1);
  const { effet, Vue } = PARTIES[choix];
  return (
    <div className="mt-9 grid items-start gap-6 lg:grid-cols-[1fr_1.18fr] lg:gap-12">
      <div className="rounded border border-[#D9DBD6] bg-[#FDFDFB] p-5 text-sm leading-5 text-[#1B1F1C] shadow-[0_18px_40px_-22px_rgb(0_0_0/.55)]">
        <div className="mb-2.5 flex justify-between gap-3 border-b-2 border-[#1B1F1C] pb-2.5">
          <span><b className="block font-display text-lg leading-6">Feuille de match</b>Seniors D2 Poule C, journée 11</span>
          <span className="text-right tabular-nums">13/12/2026<br />exemple fictif</span>
        </div>
        {PARTIES.map((p, i) => (
          <button key={p.titre} type="button" aria-pressed={i === choix} onClick={() => setChoix(i)}
            className={`block w-full rounded-md border px-2.5 py-2.5 text-left tabular-nums transition-colors ${i === choix ? "border-[#1A7044] bg-[#E3EFE6]" : "border-transparent hover:bg-[#EFF1EC]"}`}>
            <b className="block font-display text-[#444B46]">{p.titre}</b>
            {p.contenu}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        <h3 className="mb-4 font-display text-2xl font-semibold leading-tight text-ink">{effet}</h3>
        <Vue />
      </div>
    </div>
  );
}
