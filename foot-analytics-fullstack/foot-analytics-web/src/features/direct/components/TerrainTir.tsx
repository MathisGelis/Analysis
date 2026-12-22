"use client";

// Le demi-terrain offensif a l'echelle (105 m x 68 m, le but adverse en haut) pour pointer d'ou part un tir : un contact place le tir,
// un autre le deplace. Au clavier, les fleches deplacent le tir d'un metre. La position exacte nourrit le xG ; la zone du terrain
// (tiers, couloir) en est deduite pour que les cartes et les anciennes stats restent d'accord. Un tir ancien, saisi par zone, s'affiche
// au centre de sa zone (cercle creux) jusqu'a ce qu'on le replace.

import { useRef } from "react";

import { centreDeZone, deplacer, distanceAuBut, LARGEUR_M, pointDepuisPosition, positionDepuisPoint, PROFONDEUR_M, zoneDePosition, type Position } from "../lib/position";

const ECHELLE = 8;
const W = LARGEUR_M * ECHELLE;
const H = PROFONDEUR_M * ECHELLE;
const m = (v: number) => v * ECHELLE;

interface Props {
  position: Position | null;
  /** Tir ancien : seulement une zone. */
  zone: { tier: number; couloir: number } | null;
  onChoisir: (position: Position | null, zone: { tier: number; couloir: number } | null) => void;
}

export function TerrainTir({ position, zone, onChoisir }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  const choisir = (p: Position) => onChoisir(p, zoneDePosition(p));

  const depuisEvenement = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (e.detail === 0 || r.width === 0) {
      // Entree ou espace au clavier : pas de point touche, on part du point de penalty (ou on garde la position).
      if (!position) choisir({ posX: 1 - 11 / 105, posY: 0.5 });
      return;
    }
    choisir(positionDepuisPoint((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
  };
  const clavier = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const pas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const d = pas[e.key];
    if (!d) return;
    e.preventDefault();
    choisir(deplacer(position ?? { posX: 1 - 11 / 105, posY: 0.5 }, d[0], d[1]));
  };

  const affichee = position ?? (zone ? centreDeZone(zone.tier, zone.couloir) : null);
  const pt = affichee ? pointDepuisPosition(affichee) : null;
  const metres = position ? Math.round(distanceAuBut(position)) : null;

  return (
    <div>
      <div className="terrain relative overflow-hidden rounded-xl border-2" style={{ borderColor: "rgb(var(--terrain-ligne))", backgroundColor: "rgb(var(--terrain))" }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden>
          <g fill="none" stroke="rgb(var(--terrain-trace) / 0.85)" strokeWidth={2.5}>
            <rect x={m(13.84)} y={0} width={m(40.32)} height={m(16.5)} />
            <rect x={m(24.84)} y={0} width={m(18.32)} height={m(5.5)} />
            <path d={`M${m(26.7)} ${m(16.5)} A${m(9.15)} ${m(9.15)} 0 0 0 ${m(41.3)} ${m(16.5)}`} />
            <path d={`M0 ${H} H${W}`} strokeDasharray="10 8" />
          </g>
          <circle cx={m(34)} cy={m(11)} r={4} fill="rgb(var(--terrain-trace) / 0.9)" />
          <rect x={m(30.34)} y={-6} width={m(7.32)} height={9} fill="none" stroke="#fff" strokeWidth={4} />
          {pt && (
            <g>
              {position && (
                <g stroke="rgb(var(--terrain-trace) / 0.9)" strokeWidth={1.5} strokeDasharray="6 5">
                  <line x1={pt.fx * W} y1={pt.fy * H} x2={m(30.34)} y2={0} />
                  <line x1={pt.fx * W} y1={pt.fy * H} x2={m(37.66)} y2={0} />
                </g>
              )}
              <circle cx={pt.fx * W} cy={pt.fy * H} r={11} fill={position ? "#FBBF24" : "none"} stroke={position ? "#0B1020" : "#FBBF24"} strokeWidth={3} strokeDasharray={position ? undefined : "5 4"} />
            </g>
          )}
        </svg>
        <button
          ref={ref} type="button" onClick={depuisEvenement} onKeyDown={clavier}
          aria-label="Placer le tir sur le terrain : touche l'endroit du tir, ou utilise les flèches pour le déplacer d'un mètre"
          className="absolute inset-0 cursor-crosshair rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent"
        />
      </div>
      <div className="mt-1 flex min-h-5 items-center justify-between gap-2 px-1 text-[11px] text-faint">
        <span aria-live="polite">
          {metres !== null ? `À environ ${metres} m du but` : zone ? "Zone saisie avant la position exacte : touche le terrain pour préciser" : "Touche l'endroit du tir"}
        </span>
        {(position || zone) && <button type="button" className="font-semibold text-accent" onClick={() => onChoisir(null, null)}>Effacer</button>}
      </div>
    </div>
  );
}
