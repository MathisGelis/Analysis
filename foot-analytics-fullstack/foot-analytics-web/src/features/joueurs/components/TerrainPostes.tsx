// src/features/joueurs/components/TerrainPostes.tsx
//
// Terrain vu de dessus : un disque par poste ou le joueur a evolue,
// d'autant plus grand qu'il y a joue souvent, avec le nombre de matchs
// et le nom du poste. Seule la moitie de terrain utile est montree.
//
// Convention numero -> poste (celle du staff, voir foot-analytics-api/src/features/matchs/numeros-postes.ts) :
//   1  Gardien (GB)
//   2  Defenseur droit (DD)
//   3  Defenseur gauche (DG)
//   4  Defenseur central droit (DCD)
//   5  Defenseur central gauche (DCG)
//   6  Milieu defensif (MDC)
//   7  Ailier gauche (AG)
//   8  Milieu central (MC)
//   9  Buteur (BU)
//   10 Milieu offensif (MO)
//   11 Ailier droit (AD)
//   16 Gardien aussi : compte sur la pastille du gardien (1)

import React from "react";

interface Props {
  // { "6": 3, "8": 5 } -> ce joueur a porte 3 fois le 6 et 5 fois le 8
  numerosFreq: Record<string, number>;
}

// Coordonnees relatives au viewBox 100 x 140 (terrain vu de dessus,
// camp recevant en bas). L'origine SVG est en haut-gauche, on choisit
// les positions par numero comme une 4-3-3 standard.
// Convention : recevant attaque vers le haut.
const POSTES: Record<number, { x: number; y: number; label: string }> = {
  1:  { x: 50,  y: 124, label: "Gardien" },
  2:  { x: 82,  y: 100, label: "Arrière droit" },
  3:  { x: 18,  y: 100, label: "Arrière gauche" },
  4:  { x: 62,  y: 102, label: "Central droit" },
  5:  { x: 38,  y: 102, label: "Central gauche" },
  6:  { x: 50,  y: 78,  label: "Milieu défensif" },
  7:  { x: 16,  y: 40,  label: "Ailier gauche" },
  8:  { x: 36,  y: 62,  label: "Milieu central" },
  9:  { x: 50,  y: 22,  label: "Attaquant" },
  10: { x: 64,  y: 62,  label: "Milieu offensif" },
  11: { x: 84,  y: 40,  label: "Ailier droit" },
};

export function TerrainPostes({ numerosFreq }: Props) {
  // Liste des numeros utilises (1..11) avec leur frequence pour le SVG.
  const entries: { num: number; count: number; x: number; y: number; label: string }[] = [];
  // Et separement les numeros "hors terrain" (12+) qui sont des dorsaux
  // de remplacants sans poste fixe — on les listera en bas, hors map.
  const horsTerrain: { num: number; count: number }[] = [];
  for (const [k, v] of Object.entries(numerosFreq ?? {})) {
    const brut = parseInt(k, 10);
    if (!v) continue;
    const num = brut === 16 ? 1 : brut;                     // le 16 est un gardien : meme pastille que le 1
    const poste = POSTES[num];
    const deja = entries.find((e) => e.num === num);
    if (poste && deja) deja.count += v;
    else if (poste) entries.push({ num, count: v, x: poste.x, y: poste.y, label: poste.label });
    else horsTerrain.push({ num, count: v });
  }
  horsTerrain.sort((a, b) => a.num - b.num);
  const max = entries.reduce((m, e) => Math.max(m, e.count), 0);
  const total = entries.reduce((s, e) => s + e.count, 0)
              + horsTerrain.reduce((s, e) => s + e.count, 0);

  const rayon = (c: number) => 6 + 6 * (max ? c / max : 0);
  // La moitie de terrain ou il joue ; le terrain entier s'il a joue des deux cotes.
  const haut = entries.every((e) => e.y <= 78), bas = entries.every((e) => e.y >= 78);
  const [y0, hauteur] = haut ? [0, 98] : bas ? [58, 82] : [0, 140];
  const trait = { fill: "none", stroke: "rgb(var(--terrain-trace))", strokeWidth: 0.45, opacity: 0.6 };

  return (
    <div className="panel p-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-ink">Postes occupés</h2>
        <span className="text-[13px] tabular-nums text-muted">{total} match{total > 1 ? "s" : ""}</span>
      </div>

      {entries.length === 0 && horsTerrain.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Aucun numéro porté par ce joueur sur les matchs en base.</p>
      ) : entries.length > 0 && (
        <svg viewBox={`0 ${y0} 100 ${hauteur}`} className="terrain mx-auto h-auto max-h-[460px] w-full max-w-[420px] rounded-xl" role="img"
          aria-label={`Postes occupés : ${entries.map((e) => `${e.label}, ${e.count} match${e.count > 1 ? "s" : ""}`).join(" ; ")}`}>
          <rect width="100" height="140" fill="rgb(var(--terrain))" />
          {Array.from({ length: 7 }, (_, i) => <rect key={i} y={i * 20} width="100" height="10" fill="#fff" opacity="0.035" />)}
          <g {...trait}>
            <rect x="4" y="4" width="92" height="132" />
            <path d="M4 70H96" /><circle cx="50" cy="70" r="12" />
            <rect x="23" y="4" width="54" height="21" /><rect x="37.5" y="4" width="25" height="7" />
            <rect x="23" y="115" width="54" height="21" /><rect x="37.5" y="129" width="25" height="7" />
          </g>
          {entries.map((e) => {
            const r = rayon(e.count);
            return (
              <g key={e.num}>
                <circle cx={e.x} cy={e.y} r={r} fill="rgb(var(--ink))" opacity={e.count === max ? 0.96 : 0.8} />
                <text x={e.x} y={e.y + 2.3} textAnchor="middle" fontSize="6.5" fontWeight="600" fill="rgb(var(--bg))" className="font-display">{e.count}</text>
                <text x={e.x} y={e.y + r + 4.6} textAnchor="middle" fontSize="3.8" fontWeight="500" fill="rgb(var(--ink))">{e.label}</text>
              </g>
            );
          })}
        </svg>
      )}

      {(entries.length > 0 || horsTerrain.length > 0) && (
        <p className="mt-3 text-[13px] tabular-nums text-muted">
          Numéros portés : {[...entries, ...horsTerrain].sort((a, b) => b.count - a.count).map((e) => `${e.num} (${e.count})`).join(", ")}
        </p>
      )}
    </div>
  );
}
