// src/features/analyse-jeu/components/CourbeXg.tsx
//
// Le match en xG : le xG cumule de chaque equipe au fil des minutes, un point par tir, un cercle plein pour un but. On voit qui a
// cree le plus et quand, et si le score suit les occasions.

import type { TirCarte } from "../lib/jeu-types";
import { courbeXg, xgFinal } from "../lib/xg-affichage";

const W = 460, H = 190, G = 34, D = 14, B = 26, T = 12;

export function CourbeXg({ nous, eux, equipeNous = "Nous" }: { nous: readonly TirCarte[]; eux: readonly TirCarte[]; equipeNous?: string }) {
  const cn = courbeXg(nous), ce = courbeXg(eux);
  const minuteMax = Math.max(90, ...cn.map((p) => p.minute), ...ce.map((p) => p.minute));
  const haut = Math.max(1, Math.ceil(Math.max(xgFinal(cn), xgFinal(ce)) * 2) / 2);
  const X = (min: number) => G + (min / minuteMax) * (W - G - D);
  const Y = (v: number) => H - B - (v / haut) * (H - B - T);
  // Une marche par tir : le cumul reste plat entre deux tirs, puis saute.
  const chemin = (pts: ReturnType<typeof courbeXg>) => pts.map((p, i) => `${i === 0 ? "M" : "L"}${X(p.minute)} ${Y(i === 0 ? 0 : pts[i - 1].xg)} L${X(p.minute)} ${Y(p.xg)}`).join(" ") + ` L${X(minuteMax)} ${Y(xgFinal(pts))}`;
  const graduations = Array.from({ length: Math.round(haut * 2) + 1 }, (_, i) => i / 2);
  const fmt = (v: number) => v.toFixed(2).replace(".", ",");
  const lecture = `xG cumulé : ${equipeNous} ${fmt(xgFinal(cn))}, adversaire ${fmt(xgFinal(ce))}.`;
  return (
    <figure data-testid="courbe-xg">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={lecture} className="block w-full">
        {graduations.map((v) => (
          <g key={v}>
            <line x1={G} x2={W - D} y1={Y(v)} y2={Y(v)} stroke="rgb(var(--line))" strokeWidth={1} />
            {Number.isInteger(v) && <text x={G - 6} y={Y(v) + 3} textAnchor="end" fontSize={10} fill="rgb(var(--faint))">{v}</text>}
          </g>
        ))}
        {[0, 15, 30, 45, 60, 75, 90].filter((mn) => mn <= minuteMax).map((mn) => (
          <text key={mn} x={X(mn)} y={H - 8} textAnchor="middle" fontSize={10} fill="rgb(var(--faint))">{mn}&apos;</text>
        ))}
        <path d={chemin(ce)} fill="none" stroke="rgb(var(--sky))" strokeWidth={2} strokeLinejoin="round" />
        <path d={chemin(cn)} fill="none" stroke="rgb(var(--accent-strong))" strokeWidth={2.4} strokeLinejoin="round" />
        {[[cn, "rgb(var(--accent-strong))"], [ce, "rgb(var(--sky))"]].flatMap(([pts, couleur]) =>
          (pts as ReturnType<typeof courbeXg>).filter((p) => p.but).map((p, i) => (
            <circle key={`${couleur}-${i}`} cx={X(p.minute)} cy={Y(p.xg)} r={5} fill={couleur as string} stroke="#fff" strokeWidth={1.5}><title>{`But à la ${p.minute}'`}</title></circle>
          )),
        )}
        <text x={W - D} y={Y(xgFinal(cn)) - 6} textAnchor="end" fontSize={11} fontWeight={700} fill="rgb(var(--accent-strong))">{fmt(xgFinal(cn))}</text>
        <text x={W - D} y={Y(xgFinal(ce)) + 14} textAnchor="end" fontSize={11} fontWeight={700} fill="rgb(var(--sky))">{fmt(xgFinal(ce))}</text>
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 text-[11px] text-muted">
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-accentstrong" />{equipeNous}</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky" />Adversaire</span>
        <span>Cercle plein = but</span>
      </figcaption>
    </figure>
  );
}
