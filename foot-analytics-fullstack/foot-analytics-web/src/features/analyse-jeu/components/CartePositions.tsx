// src/features/analyse-jeu/components/CartePositions.tsx
//
// Les tirs places a l'echelle sur le demi-terrain offensif (105 m x 68 m, le but en haut) : un cercle par tir, sa taille suit le xG,
// plein = but. Seuls les tirs saisis avec une position exacte y figurent ; les autres restent dans la carte des zones.

import type { TirCarte } from "../lib/jeu-types";
import { tirsPositionnes } from "../lib/xg-affichage";

const ECHELLE = 6;
const LARGEUR_M = 68;
const PROFONDEUR_M = 52.5;
const W = LARGEUR_M * ECHELLE;
const H = PROFONDEUR_M * ECHELLE;
const m = (v: number) => v * ECHELLE;

export function CartePositions({ tirs, nom }: { tirs: readonly TirCarte[]; nom: string }) {
  const { places, sansPosition, loin } = tirsPositionnes(tirs);
  if (places.length === 0) return null;
  return (
    <div data-testid="carte-positions">
      <div className="terrain overflow-hidden rounded-xl border-2" style={{ borderColor: "rgb(var(--terrain-ligne))", backgroundColor: "rgb(var(--terrain))" }}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${nom} : ${places.length} tir${places.length > 1 ? "s" : ""} placé${places.length > 1 ? "s" : ""} à l'échelle`} className="block w-full">
          <g fill="none" stroke="rgb(var(--terrain-trace) / 0.8)" strokeWidth={2}>
            <rect x={m(13.84)} y={0} width={m(40.32)} height={m(16.5)} />
            <rect x={m(24.84)} y={0} width={m(18.32)} height={m(5.5)} />
            <path d={`M${m(26.7)} ${m(16.5)} A${m(9.15)} ${m(9.15)} 0 0 0 ${m(41.3)} ${m(16.5)}`} />
          </g>
          <rect x={m(30.34)} y={-4} width={m(7.32)} height={7} fill="none" stroke="#fff" strokeWidth={3} />
          {places.map((t, i) => {
            const cx = t.posY * W;
            const cy = Math.min(H - 4, ((1 - t.posX) * 105) * ECHELLE);
            const r = 4 + Math.min(0.8, t.xg) * 22;
            const but = t.resultat === "but";
            return (
              <circle key={i} cx={cx} cy={cy} r={r} fill={but ? "#F87171" : "rgba(255,255,255,0.22)"} stroke="#fff" strokeWidth={1.6}>
                <title>{`${t.minute}' · xG ${t.xg.toFixed(2).replace(".", ",")}${but ? " · but" : ""}`}</title>
              </circle>
            );
          })}
        </svg>
      </div>
      <p className="mt-1 text-[11px] text-faint">
        Cercle = tir, taille = xG, plein rouge = but.
        {sansPosition > 0 && ` ${sansPosition} tir${sansPosition > 1 ? "s" : ""} saisi${sansPosition > 1 ? "s" : ""} par zone seulement.`}
        {loin > 0 && ` ${loin} tir${loin > 1 ? "s" : ""} de plus loin que le milieu de terrain non affiché${loin > 1 ? "s" : ""}.`}
      </p>
    </div>
  );
}
