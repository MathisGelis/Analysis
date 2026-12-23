// src/features/presentation/components/Stade.tsx
//
// Le decor de la page publique : un stade municipal au crepuscule et notre onze en place. Dessine cote serveur, purement decoratif
// (masque aux lecteurs d'ecran). Le meme vert de nuit comme de jour : c'est une image, pas une surface de l'interface.

import { encreSur } from "@/features/clubs/lib/club-identite";
import { CORPS_MAILLOT, MAILLOT_GARDIEN } from "@/features/clubs/lib/maillot";
import { COULEURS, ONZE } from "@/features/presentation/lib/exemple";
import { arc, arrondi, echelle, projeter, tracer, type Vue } from "@/features/presentation/lib/perspective";

/** L'image est cadree sur son bas et son milieu ; le terrain est decale a droite pour laisser le ciel au texte. */
const VUES = {
  bureau: { vue: { largeur: 2600, hauteur: 850, horizon: 452, centre: 1505, recul: 27 }, maillot: 4.7, decor: 1.05 },
  mobile: { vue: { largeur: 760, hauteur: 800, horizon: 512, centre: 380, recul: 27 }, maillot: 5.2, decor: 0.62 },
} as const;

/** Lisiere d'arbres : une suite de bosses irregulieres, toujours les memes. */
function lisiere(largeur: number, sol: number, pas: number, hauteur: (x: number) => number): string {
  let d = `M0 ${sol}`;
  for (let x = 0; x <= largeur + pas; x += pas) {
    const h = hauteur(x);
    d += `Q${x + pas / 2} ${arrondi(sol - h * 1.7)} ${x + pas} ${arrondi(sol - h * 0.65)}`;
  }
  return `${d}V${sol + 6}H0Z`;
}

const LIGNES: readonly (readonly [number, number])[][] = [
  [[0, 0], [68, 0], [68, 105], [0, 105], [0, 0]],
  [[0, 52.5], [68, 52.5]],
  [[13.85, 0], [13.85, 16.5], [54.15, 16.5], [54.15, 0]],
  [[24.85, 0], [24.85, 5.5], [43.15, 5.5], [43.15, 0]],
  [[13.85, 105], [13.85, 88.5], [54.15, 88.5], [54.15, 105]],
  arc(34, 52.5, 9.15, 0, Math.PI * 2),
  arc(34, 11, 9.15, 0.64, 2.5),
];

export function Stade({ format, className = "" }: { format: keyof typeof VUES; className?: string }) {
  const { vue, maillot, decor } = VUES[format];
  const id = (nom: string) => `stade-${format}-${nom}`;
  const sol = projeter(vue as Vue, 34, 118)[1];
  const [butG, butY] = projeter(vue, 30.3, 105);
  const [butD] = projeter(vue, 37.7, 105);
  const hauteurBut = arrondi(2.6 * echelle(vue, 105));
  const tribune = vue.centre - 150 * decor;

  return (
    <svg viewBox={`0 0 ${vue.largeur} ${vue.hauteur}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id("ciel")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#14231F" /><stop offset=".62" stopColor="#2D4A44" /><stop offset="1" stopColor="#8FA08C" />
        </linearGradient>
        <linearGradient id={id("herbe")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4D7D58" /><stop offset="1" stopColor="#274A33" />
        </linearGradient>
        <clipPath id={id("corps")}><path d={CORPS_MAILLOT} /></clipPath>
      </defs>

      <rect width={vue.largeur} height={vue.horizon + 60} fill={`url(#${id("ciel")})`} />
      <path d={lisiere(vue.largeur, sol, 34, (x) => 26 + 13 * Math.sin(x * 0.021) + 8 * Math.sin(x * 0.057 + 1))} fill="#3C5650" />
      <path d={lisiere(vue.largeur, sol, 22, (x) => 14 + 6 * Math.sin(x * 0.05 + 2) + 4 * Math.sin(x * 0.13))} fill="#213A33" />

      {/* La tribune et le club-house, lumiere allumee. */}
      <g transform={`translate(${arrondi(tribune)} ${arrondi(sol - 54 * decor)}) scale(${decor})`}>
        <path d="M-14 0H314L300-13H8Z" fill="#101A17" />
        <path d="M0 0h300v56H0Z" fill="#1A2925" />
        <path d="M14 8h272v7H14ZM14 21h272v7H14ZM14 34h272v7H14Z" fill="#35504A" />
        {Array.from({ length: 26 }, (_, i) => (
          <circle key={i} cx={22 + ((i * 37) % 258)} cy={10 + (i % 3) * 13} r="3.3" fill={["#C9BDA6", "#8B5E4A", "#D9D3C4", "#6B7F86"][i % 4]} />
        ))}
        <path d="M0 0v56M100 0v56M200 0v56M300 0v56" stroke="#0D1513" strokeWidth="4" />
        <g transform="translate(330 22)">
          <path d="M-6 0 40-17 88 0Z" fill="#101A17" />
          <path d="M0 0h82v34H0Z" fill="#46534C" />
          <path d="M10 9h14v12H10ZM32 9h14v12H32Z" fill="#F0D79A" />
          <path d="M58 9h13v25H58Z" fill="#24302B" />
        </g>
      </g>

      <rect y={sol} width={vue.largeur} height={vue.hauteur - sol} fill="#27452F" />
      <polygon points={tracer(vue, [[-3, -6], [71, -6], [71, 108], [-3, 108]])} fill={`url(#${id("herbe")})`} />
      {Array.from({ length: 10 }, (_, i) => (
        <polygon key={i} fill="#FFF" fillOpacity=".055"
          points={tracer(vue, [[0, i * 10.5], [68, i * 10.5], [68, i * 10.5 + 5.25], [0, i * 10.5 + 5.25]])} />
      ))}
      <g fill="none" stroke="#F0F5EE" strokeOpacity=".8" strokeWidth={format === "bureau" ? 2.2 : 1.5}>
        {LIGNES.map((l, i) => <polyline key={i} points={tracer(vue, l)} />)}
      </g>
      <path d={`M${butG} ${butY}v${-hauteurBut}H${butD}v${hauteurBut}`} fill="#FFF" fillOpacity=".14" stroke="#FFF" strokeWidth="2" />

      {/* Projecteurs */}
      {([[-12, 100], [80, 100], [77, 56]] as const).map(([large, long]) => {
        const [x, y] = projeter(vue, large, long);
        const e = echelle(vue, long);
        const h = 21 * e, l = 4.6 * e;
        return (
          <g key={`${large}-${long}`}>
            <path d={`M${x} ${y}V${arrondi(y - h)}`} stroke="#0E1614" strokeWidth={Math.max(2.5, arrondi(0.42 * e))} />
            <rect x={arrondi(x - l / 2)} y={arrondi(y - h - l * 0.42)} width={arrondi(l)} height={arrondi(l * 0.46)} rx="2" fill="#101917" />
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} cx={arrondi(x - l * 0.36 + i * l * 0.24)} cy={arrondi(y - h - l * 0.19)} r={arrondi(l * 0.09)} fill="#FFF6DA" />
            ))}
          </g>
        );
      })}

      {/* Les joueurs, du plus loin au plus pres. */}
      {[...ONZE].sort((a, b) => b.long - a.long).map((j) => {
        const [x, y] = projeter(vue, j.large, j.long);
        const h = maillot * echelle(vue, j.long);
        const gardien = j.numero === 1;
        const fond = gardien ? MAILLOT_GARDIEN : COULEURS.maillot;
        const bords = gardien ? "#2A2A22" : COULEURS.bords;
        return (
          <g key={j.numero}>
            <ellipse cx={arrondi(x + h * 0.18)} cy={y} rx={arrondi(h * 0.5)} ry={arrondi(h * 0.11)} fill="#0C1A12" opacity=".42" />
            <g transform={`translate(${arrondi(x - h * 0.48)} ${arrondi(y - h * 1.03)}) scale(${Math.round((h / 210) * 1000) / 1000})`}>
              <g clipPath={`url(#${id("corps")})`}>
                <path d={CORPS_MAILLOT} fill={fond} />
                <path d="M20 20 60 0l130 170-34 40Z" fill={bords} opacity=".2" />
                <path d="M112 0h100v210h-78c14-60 4-130-22-210Z" fill="#000" opacity=".16" />
                <path d="M4 78L36 95M196 78L164 95" stroke={bords} strokeWidth="20" />
              </g>
              <path d="M70 14C80 27 120 27 130 14L123 11C113 19 87 19 77 11Z" fill={bords} />
              <text x="100" y="152" textAnchor="middle" className="font-display" fontWeight="700" fontSize="92" fill={encreSur(fond)}>{j.numero}</text>
            </g>
            {h > 46 && (
              <text x={x} y={arrondi(y + Math.min(24, h * 0.22))} textAnchor="middle" className="font-display" fontWeight="600" fontSize={arrondi(Math.max(13, Math.min(20, h * 0.16)))} fill="#FFF" stroke="#1D3A28" strokeWidth="3" paintOrder="stroke">{j.nom}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
