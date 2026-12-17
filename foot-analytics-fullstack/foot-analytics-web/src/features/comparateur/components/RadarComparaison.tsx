// src/features/comparateur/components/RadarComparaison.tsx
//
// Le radar des joueurs compares : un axe par mesure, du centre (le plus faible de la poule a ce poste) au bord (le meilleur). Un joueur
// qui a peu joue est trace en pointilles. Une alternative textuelle donne les rangs.

import { type LigneComparee, type Mesure, nomComplet } from "../lib/comparateur";

export const COULEURS = ["rgb(var(--accent-strong))", "rgb(var(--amber))", "rgb(var(--sky))", "rgb(var(--win))"] as const;

const W = 440, H = 330, CX = W / 2, CY = 162, R = 108;

export function RadarComparaison({ lignes, mesures }: { lignes: readonly LigneComparee[]; mesures: readonly Mesure[] }) {
  const n = mesures.length;
  const pt = (i: number, r: number): [number, number] => [CX + Math.sin((i / n) * 2 * Math.PI) * r, CY - Math.cos((i / n) * 2 * Math.PI) * r];
  const lecture = lignes.map((l) => `${nomComplet(l.joueur)} : ${mesures.map((m) => `${m.libelle} ${l.rangs[m.cle] ?? "sans valeur"}`).join(", ")}`).join(". ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Radar des rangs sur 100 parmi les joueurs du même poste. ${lecture}`} className="mx-auto block w-full max-w-[460px]" data-testid="radar-comparaison">
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={mesures.map((_, i) => pt(i, R * k).join(",")).join(" ")} fill="none" stroke="rgb(var(--line))" strokeWidth={1} />
      ))}
      {mesures.map((m, i) => {
        const [x, y] = pt(i, R);
        const [lx, ly] = pt(i, R + 20);
        return (
          <g key={m.cle}>
            <line x1={CX} y1={CY} x2={x} y2={y} stroke="rgb(var(--line))" />
            <text x={lx} y={ly + 4} textAnchor={lx < CX - 5 ? "end" : lx > CX + 5 ? "start" : "middle"} fontSize={11} fontWeight={600} fill="rgb(var(--muted))">{m.libelle.replace(/ \(.*\)$/, "")}</text>
          </g>
        );
      })}
      {lignes.map((l, k) => {
        const rangs = mesures.map((m) => l.rangs[m.cle]);
        if (rangs.every((r) => r === null)) return null;
        const points = rangs.map((r, i) => pt(i, (R * (r ?? 0)) / 100).join(",")).join(" ");
        return <polygon key={l.cle} points={points} fill={COULEURS[k]} fillOpacity={0.14} stroke={COULEURS[k]} strokeWidth={2.2} strokeDasharray={l.fiable ? undefined : "5 4"} />;
      })}
    </svg>
  );
}
