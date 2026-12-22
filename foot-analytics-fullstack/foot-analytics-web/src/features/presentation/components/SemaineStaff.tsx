"use client";
// src/features/presentation/components/SemaineStaff.tsx
//
// La semaine d'un staff, jour par jour : ce que l'application apporte a chaque moment.

import { useState } from "react";

import { ApercuClassement, ApercuComposition, ApercuDirect, ApercuPrematch, ApercuSeance } from "./Apercus";

const JOURS = [
  { jour: "Dimanche", moment: "le match", titre: "Saisir le match au bord du terrain", Vue: ApercuDirect,
    texte: "Buts, cartons et remplacements se notent sur un téléphone. La saisie peut être confiée à un parent, qui ne verra rien d'autre. Essayez les boutons." },
  { jour: "Lundi", moment: "le bilan", titre: "Faire le point sur la poule", Vue: ApercuClassement,
    texte: "Le classement et la forme se construisent avec les feuilles importées, match après match." },
  { jour: "Mardi", moment: "la séance", titre: "Préparer l'entraînement", Vue: ApercuSeance,
    texte: "Les exercices viennent de la bibliothèque, et la semaine se prépare sur un seul écran." },
  { jour: "Jeudi", moment: "l'adversaire", titre: "Lire l'équipe d'en face", Vue: ApercuPrematch,
    texte: "Le rapport compare les deux équipes sur leurs vrais matchs. Il s'exporte pour être projeté ou imprimé." },
  { jour: "Samedi", moment: "la composition", titre: "Poser le onze", Vue: ApercuComposition,
    texte: "Les blessés et les expulsés du dernier match sont écartés, et les joueurs mutés sont comptés avant le coup d'envoi." },
] as const;

export function SemaineStaff() {
  const [choix, setChoix] = useState(3);
  const { titre, texte, Vue } = JOURS[choix];
  return (
    <>
      <div role="group" aria-label="Jour de la semaine" className="mt-9 grid grid-cols-2 border-b border-line sm:grid-cols-5">
        {JOURS.map((j, i) => (
          <button key={j.jour} type="button" aria-pressed={i === choix} onClick={() => setChoix(i)}
            className={`-mb-px min-h-16 border-b-[3px] py-3 pr-3 text-left text-muted transition-colors ${i === choix ? "border-accent" : "border-transparent hover:border-line2"}`}>
            <b className={`block font-display text-xl leading-6 ${i === choix ? "text-ink" : ""}`}>{j.jour}</b>{j.moment}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-6 pt-7 lg:grid-cols-[1fr_1.9fr] lg:gap-12" aria-live="polite">
        <div>
          <h3 className="mb-2.5 font-display text-2xl font-semibold leading-tight text-ink">{titre}</h3>
          <p className="text-muted">{texte}</p>
        </div>
        <Vue />
      </div>
    </>
  );
}
