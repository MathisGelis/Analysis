"use client";
// src/features/matchs/components/FeuilleTerrain.tsx
//
// Le match d'un coup d'oeil : les faits sur une frise (recevant au-dessus, visiteur en dessous) et les vingt-deux joueurs sur un seul
// terrain, aux couleurs des clubs. Toucher un fait met en avant le ou les joueurs concernes.

import { useMemo, useState } from "react";

import { encreSur, identiteClub } from "@/features/clubs/lib/club-identite";
import { estNumeroGardien } from "@/features/tactique/lib/composition";
import { libelleFormation } from "@/shared/lib/formation";
import type { EvenementMatch } from "@/shared/lib/types";

import {
  faitPrincipal, groupesDeLaFrise, minuteFait, phraseFait, placesDuDispositif, type CoteMatch,
} from "../lib/feuille-terrain";
import { IconeFait } from "./IconeFait";

export interface TitulaireTerrain { numero: number; nom: string; prenom: string; capitaine: boolean; carton?: "jaune" | "rouge" }
export interface EquipeTerrain {
  club: { id: string; nom: string; couleur?: string | null; couleur2?: string | null };
  formation: string | null;
  titulaires: TitulaireTerrain[];
}

interface Couleurs { fond: string; encre: string }

/** Deux maillots trop proches ne se distinguent plus sur le terrain. */
function proches(a: string, b: string): boolean {
  if (!a.startsWith("#") || !b.startsWith("#")) return a === b;
  const [x, y] = [a, b].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  return Math.hypot(...x.map((v, i) => v - y[i])) < 90;
}

function couleursClub(club: EquipeTerrain["club"]): Couleurs {
  const { couleurPerso, teinte } = identiteClub(club);
  return couleurPerso ? { fond: couleurPerso, encre: encreSur(couleurPerso) } : { fond: `rgb(var(--${teinte}))`, encre: "rgb(var(--bg))" };
}

export function FeuilleTerrain({ dom, ext, evenements }: { dom: EquipeTerrain; ext: EquipeTerrain; evenements: EvenementMatch[] }) {
  const [choisi, setChoisi] = useState<string | null>(null);
  const groupes = useMemo(() => groupesDeLaFrise(evenements), [evenements]);
  const groupe = groupes.find((g) => g.cle === choisi) ?? null;
  const fin = Math.max(90, ...groupes.map((g) => g.minute));
  const concernes = useMemo(() => new Set(groupe?.faits.flatMap((f) => [f.joueur, f.joueur2].filter(Boolean).map((n) => `${groupe.cote}|${n}`))), [groupe]);

  const cDom = couleursClub(dom.club);
  const cExt = couleursClub(ext.club);
  // Memes couleurs : le visiteur joue en blanc.
  const couleurs = { dom: cDom, ext: proches(cDom.fond, cExt.fond) ? { fond: "#F2F2EE", encre: "#000000" } : cExt };
  const avecJoueurs = dom.titulaires.length + ext.titulaires.length > 0;
  const equipes = { dom, ext };

  return (
    <>
      {groupes.length > 0 && (
        <section className="panel p-5" aria-labelledby="fil-du-match">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="fil-du-match" className="font-display text-xl font-bold text-ink">Le fil du match</h2>
            {avecJoueurs && <span className="text-[13px] text-muted">Touche un fait pour retrouver le joueur sur le terrain</span>}
          </div>
          <div className="overflow-x-auto">
            <div className="relative mx-6 h-[156px] min-w-[680px]">
              <hr className="absolute inset-x-0 top-[73px] h-0.5 border-0 bg-line2" />
              {[0, 15, 30, 45, 60, 75, 90, ...(fin >= 105 ? [105, 120] : [])].filter((m) => m <= fin).map((m) => (
                <span key={m} aria-hidden className="absolute top-[80px] -translate-x-1/2 text-[13px] leading-4 tabular-nums text-muted" style={{ left: `${(m / fin) * 100}%` }}>{m}′</span>
              ))}
              {groupes.map((g) => {
                const actif = g.cle === choisi;
                return (
                  <button key={g.cle} type="button" aria-pressed={actif} onClick={() => setChoisi(actif ? null : g.cle)}
                    aria-label={`${equipes[g.cote].club.nom} : ${g.faits.map((f) => `${minuteFait(f)} ${phraseFait(f)}`).join(" ; ")}`}
                    className={`absolute flex w-11 -translate-x-1/2 flex-col items-center justify-center gap-1 rounded-[10px] border text-ink transition-colors ${
                      g.cote === "dom" ? "top-2 h-[52px]" : "top-[102px] h-[50px]"} ${actif ? "border-accent bg-accent/15" : "border-line2 bg-panel hover:bg-panel2"}`}
                    style={{ left: `${(g.minute / fin) * 100}%` }}>
                    <span className="flex h-[18px] items-center gap-0.5">
                      <IconeFait fait={faitPrincipal(g.faits)} />
                      {g.faits.length > 1 && <span className="text-[11px] tabular-nums text-muted">+{g.faits.length - 1}</span>}
                    </span>
                    <span className="font-display text-sm font-semibold leading-none tabular-nums">{minuteFait(g.faits[0])}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div aria-live="polite" className={groupe ? "mt-3 text-sm" : "text-sm"}>
            {groupe && (
              <ul className="space-y-1.5">
                {groupe.faits.map((f, i) => (
                  <li key={`${groupe.cle}-${i}`} className="flex items-start gap-3">
                    <span className="w-12 shrink-0 tabular-nums text-muted">{minuteFait(f)}</span>
                    <span className="text-ink">{phraseFait(f)}{f.motif && <span className="text-muted">, {f.motif}</span>}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {avecJoueurs && (
        <section aria-label="Les deux onze sur le terrain">
          <div className="mb-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm">
            {(["dom", "ext"] as const).map((cote) => (
              <span key={cote} className="flex items-center gap-2">
                <span aria-hidden className="h-3 w-3 rounded-full ring-1 ring-line2" style={{ background: couleurs[cote].fond }} />
                <span className="text-ink">{equipes[cote].club.nom}</span>
                <span className="text-muted">{equipes[cote].formation ? libelleFormation(equipes[cote].formation) : "4-4-2 par défaut"}</span>
              </span>
            ))}
          </div>
          <Terrain vertical={false} className="max-sm:hidden" equipes={equipes} couleurs={couleurs} concernes={concernes} />
          <Terrain vertical className="mx-auto max-w-[460px] sm:hidden" equipes={equipes} couleurs={couleurs} concernes={concernes} />
        </section>
      )}
    </>
  );
}

const LONG = 1050, LARGE = 680, MARGE = 40;

function Terrain({ vertical, equipes, couleurs, concernes, className }: {
  vertical: boolean; equipes: Record<CoteMatch, EquipeTerrain>; couleurs: Record<CoteMatch, Couleurs>; concernes: ReadonlySet<string>; className: string;
}) {
  // Repere du terrain couche : x le long, y en travers. Debout, on echange les deux axes.
  const [L, l] = vertical ? [900, 640] : [LONG, LARGE];
  const pt = (x: number, y: number) => (vertical ? { x: MARGE / 2 + y, y: MARGE + x } : { x: MARGE + x, y: MARGE + y });
  const rect = (x: number, y: number, w: number, h: number) => ({ ...pt(x, y), width: vertical ? h : w, height: vertical ? w : h });
  const [W, H] = vertical ? [l + MARGE, L + 2 * MARGE] : [L + 2 * MARGE, l + 2 * MARGE];
  const centre = pt(L / 2, l / 2);
  const surface = 0.157 * L, but = 0.052 * L;
  const r = vertical ? 27 : 25;
  const enAvant = concernes.size > 0;

  const joueurs = (["dom", "ext"] as const).flatMap((cote) => {
    const places = placesDuDispositif(equipes[cote].formation);
    return equipes[cote].titulaires.slice(0, places.length).map((j, i) => {
      const { profondeur, largeur } = places[i];
      const x = (L / 2) * profondeur;
      return { j, cote, ...(cote === "dom" ? pt(x, l * largeur) : pt(L - x, l * (1 - largeur))) };
    });
  });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`terrain h-auto w-full rounded-xl ${className}`} role="img"
      aria-label={(["dom", "ext"] as const).map((c) => `${equipes[c].club.nom} : ${equipes[c].titulaires.map((j) => `${j.numero} ${j.nom}`).join(", ")}`).join(". ")}>
      <rect width={W} height={H} fill="rgb(var(--terrain))" />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} {...(vertical ? { y: (i * H) / 8, width: W, height: H / 16 } : { x: (i * W) / 8, height: H, width: W / 16 })} fill="#fff" opacity="0.03" />
      ))}
      <g stroke="rgb(var(--terrain-trace))" strokeOpacity="0.65" strokeWidth="3" fill="none">
        <rect {...rect(0, 0, L, l)} />
        <rect {...rect(L / 2, 0, 0, l)} />
        <circle cx={centre.x} cy={centre.y} r="92" />
        {[0, 1].map((c) => (
          <g key={c}>
            <rect {...rect(c ? L - surface : 0, l * 0.2, surface, l * 0.6)} />
            <rect {...rect(c ? L - but : 0, l * 0.365, but, l * 0.27)} />
          </g>
        ))}
      </g>
      {joueurs.map(({ j, cote, x, y }) => {
        const gardien = estNumeroGardien(j.numero);
        const { fond, encre } = gardien ? { fond: "#E4E6E2", encre: "#1B1F1C" } : couleurs[cote];
        const vise = concernes.has(`${cote}|${j.nom} ${j.prenom}`);
        const nom = j.nom.length > 12 ? `${j.nom.slice(0, 11)}…` : j.nom;
        return (
          <g key={`${cote}-${j.numero}-${j.nom}`} transform={`translate(${x},${y})`} opacity={enAvant && !vise ? 0.35 : 1} className="transition-opacity">
            {vise && <circle r={r + 8} fill="none" stroke="#fff" strokeWidth="3" />}
            <circle r={r} fill={fond} stroke="#F4F6F2" strokeWidth="3" />
            <text textAnchor="middle" y={r * 0.38} fontSize={r * 1.1} fontWeight="600" fill={encre} className="font-display">{j.numero}</text>
            {j.carton && <rect x={r * 0.62} y={-r - 4} width="12" height="17" rx="2.5" fill={j.carton === "rouge" ? "#D8343A" : "#E9B81F"} stroke="#1B1F1C" strokeOpacity="0.35" />}
            <text textAnchor="middle" y={r + 21} fontSize={vertical ? 19 : 16} fontWeight="500" fill="rgb(var(--terrain-trace))"
              stroke="rgb(var(--terrain))" strokeWidth="4" paintOrder="stroke">{nom}{j.capitaine && " (C)"}</text>
          </g>
        );
      })}
    </svg>
  );
}
