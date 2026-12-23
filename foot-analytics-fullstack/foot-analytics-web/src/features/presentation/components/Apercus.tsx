"use client";
// src/features/presentation/components/Apercus.tsx
//
// Petites vues de l'application pour la page publique, remplies avec les donnees inventees de lib/exemple.ts.

import { useState } from "react";

import { ADVERSAIRE, BUTEURS, CARTONS, CLASSEMENT, COMPARATIF, COULEURS, MINUTES_POSSIBLES, NOTRE_CLUB, ONZE, SEANCE, TEMPS_DE_JEU } from "@/features/presentation/lib/exemple";
import { MAILLOT_GARDIEN } from "@/features/clubs/lib/maillot";
import { FormeStrip } from "@/shared/ui/Charts";

const virgule = (v: number) => String(v).replace(".", ",");

function Cadre({ titre, precision, children }: { titre: string; precision?: string; children: React.ReactNode }) {
  return (
    <div className="panel p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="font-display text-xl font-semibold text-ink">{titre}</h4>
        {precision && <span className="text-sm text-muted">{precision}</span>}
      </div>
      {children}
    </div>
  );
}

const LIGNE = "flex min-h-12 items-center gap-3 border-t border-line py-2 first:border-t-0";

export function ApercuClassement() {
  return (
    <Cadre titre="Classement" precision="après 11 journées">
      <ol>
        {CLASSEMENT.map((e, i) => (
          <li key={e.nom} className={`${LIGNE} ${e.nom === NOTRE_CLUB ? "-mx-3 rounded-lg border-transparent bg-accent/10 px-3" : ""}`}>
            <span className="w-6 text-muted tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 text-ink">{e.nom}</span>
            <span className="hidden sm:block"><FormeStrip values={[...e.forme]} /></span>
            <b className="w-8 text-right font-display text-xl tabular-nums text-ink">{e.points}</b>
          </li>
        ))}
      </ol>
    </Cadre>
  );
}

export function ApercuMinutes() {
  return (
    <Cadre titre="Temps de jeu" precision="minutes sur 11 matchs">
      <ul>
        {TEMPS_DE_JEU.map((j) => (
          <li key={j.nom} className={LIGNE}>
            <span className="w-[38%] text-ink">{j.nom}</span>
            <span className="h-2 flex-1 overflow-hidden rounded bg-panel3" aria-hidden="true">
              <span className="block h-full bg-muted" style={{ width: `${(j.minutes / MINUTES_POSSIBLES) * 100}%` }} />
            </span>
            <b className="w-11 text-right font-display text-lg tabular-nums text-ink">{j.minutes}</b>
          </li>
        ))}
      </ul>
    </Cadre>
  );
}

export function ApercuButs() {
  return (
    <Cadre titre="Buteurs" precision="cette saison">
      <ul>
        {BUTEURS.map((j) => (
          <li key={j.nom} className={LIGNE}>
            <span className="flex-1 text-ink">{j.nom}</span>
            <span className="tabular-nums text-muted">{j.detail}</span>
          </li>
        ))}
      </ul>
    </Cadre>
  );
}

export function ApercuCartons() {
  return (
    <Cadre titre="Discipline" precision="cartons jaunes par joueur">
      <ul>
        {CARTONS.map((j) => (
          <li key={j.nom} className={LIGNE}>
            <span className="flex-1 text-ink">{j.nom}</span>
            <span className="flex gap-1" aria-hidden="true">
              {Array.from({ length: j.jaunes }, (_, i) => <span key={i} className="h-3.5 w-2.5 rounded-[2px] bg-[#E9B81F]" />)}
            </span>
            <b className="w-6 text-right font-display text-lg tabular-nums text-ink">{j.jaunes}</b>
          </li>
        ))}
      </ul>
    </Cadre>
  );
}

export function ApercuComposition() {
  return (
    <svg viewBox="-3 -3 82 74" role="img" aria-label={`Composition en 4-3-3 : ${ONZE.map((j) => j.nom).join(", ")}`} className="block h-auto w-full rounded-xl">
      <rect x="-3" y="-3" width="82" height="74" fill="#2F4F3B" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={6 + i * 20} y="-3" width="10" height="74" fill="#33553F" />)}
      <g fill="none" stroke="#EEF6EC" strokeOpacity=".7" strokeWidth=".35">
        <path d="M0 0H79M0 68H79M0 0V68M52.5 0V68M0 13.85H16.5V54.15H0M0 24.85H5.5V43.15H0" />
        <circle cx="52.5" cy="34" r="9.15" />
      </g>
      {ONZE.map((j) => {
        const x = Math.round(j.long * 10.3) / 10;
        const gardien = j.numero === 1;
        return (
          <g key={j.numero} textAnchor="middle">
            <circle cx={x} cy={j.large} r="3.3" fill={gardien ? MAILLOT_GARDIEN : COULEURS.maillot} stroke="#FFF" strokeWidth=".35" />
            <text x={x} y={j.large + 1.35} className="font-display" fontWeight="600" fontSize="3.9" fill={gardien ? "#1A1C1A" : "#FFF"}>{j.numero}</text>
            <text x={x} y={j.large + 7} fontWeight="500" fontSize="2.9" fill="#FFF" stroke="#22392B" strokeWidth=".6" paintOrder="stroke">{j.nom}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function ApercuPrematch() {
  return (
    <Cadre titre="Valdoise et Sud-Lac" precision="moyennes par match">
      <ul>
        {COMPARATIF.map((l) => (
          <li key={l.titre} className="grid min-h-11 grid-cols-[2rem_1fr_5.5rem_1fr_2rem] items-center gap-2 border-t border-line first:border-t-0 sm:grid-cols-[2.5rem_1fr_7.5rem_1fr_2.5rem]">
            <b className="text-right font-display text-lg tabular-nums text-ink">{virgule(l.nous)}</b>
            <span className="h-3 justify-self-end rounded-[3px] bg-accentstrong" style={{ width: `${(l.nous / l.max) * 100}%` }} aria-hidden="true" />
            <span className="order-first col-span-5 pt-2 text-center text-sm leading-tight text-muted sm:order-none sm:col-span-1 sm:pt-0">{l.titre}</span>
            <span className="col-start-4 h-3 rounded-[3px] bg-faint" style={{ width: `${(l.eux / l.max) * 100}%` }} aria-hidden="true" />
            <b className="font-display text-lg tabular-nums text-ink">{virgule(l.eux)}</b>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex items-center gap-4 border-t border-line pt-3 text-ink">
        <b className="font-display text-3xl tabular-nums text-accent">9</b>
        de leurs 17 buts encaissés arrivent après la 60ᵉ minute
      </p>
    </Cadre>
  );
}

export function ApercuSeance() {
  return (
    <Cadre titre="Mardi, 19:30" precision="1 h 25 de séance">
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SEANCE.map((e) => (
          <li key={e.nom} className="rounded-[10px] bg-panel2 p-3.5">
            <b className="block font-display text-lg leading-snug text-ink">{e.nom}</b>
            <span className="text-sm tabular-nums text-muted">{e.duree}</span>
            <span className="mt-2 block text-sm text-ink">{e.detail}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted">Objectif : ressortir proprement face à un pressing haut.</p>
    </Cadre>
  );
}

const ACTIONS = [
  { libelle: "But", fait: "But d'Enzo Roux", nous: 1, eux: 0 },
  { libelle: "Carton jaune", fait: "Carton jaune pour Yanis Morel", nous: 0, eux: 0 },
  { libelle: "Remplacement", fait: "Nassim Benali remplace Sami Haddad", nous: 0, eux: 0 },
  { libelle: "But adverse", fait: `But pour ${ADVERSAIRE}`, nous: 0, eux: 1 },
] as const;

export function ApercuDirect() {
  const [faits, setFaits] = useState<{ minute: string; texte: string }[]>([
    { minute: "12′", texte: "But de Malik Diallo" }, { minute: "31′", texte: `But pour ${ADVERSAIRE}` },
  ]);
  const [score, setScore] = useState<[number, number]>([1, 1]);
  return (
    <div className="panel p-5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 font-display text-lg font-semibold leading-tight text-ink">
        <span>{NOTRE_CLUB}</span>
        <span className="text-4xl tabular-nums sm:text-5xl" aria-live="polite" aria-label={`Score : ${score[0]} à ${score[1]}`} role="status">{score[0]} – {score[1]}</span>
        <span className="text-right">{ADVERSAIRE}</span>
      </div>
      <div className="my-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {ACTIONS.map((a) => (
          <button key={a.libelle} type="button" className="btn min-h-16 justify-center"
            onClick={() => { setFaits((f) => [...f, { minute: "52′", texte: a.fait }]); setScore(([n, e]) => [n + a.nous, e + a.eux]); }}>
            {a.libelle}
          </button>
        ))}
      </div>
      <ul>
        {faits.slice(-4).reverse().map((f, i) => (
          <li key={faits.length - i} className={LIGNE}>
            <b className="w-9 font-display text-lg tabular-nums text-ink">{f.minute}</b><span className="text-ink">{f.texte}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
