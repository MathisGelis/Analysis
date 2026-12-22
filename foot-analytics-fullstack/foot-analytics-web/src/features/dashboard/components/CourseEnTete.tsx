"use client";
// src/features/dashboard/components/CourseEnTete.tsx
//
// La saison d'un coup d'oeil : la courbe des points face au premier et, dessous, une case par match. Toucher une case dit ce qui s'est
// passe ce jour-la et mene a la feuille.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import type { ResultatMatch } from "@/features/matchs/lib/matchs-equipe";

export interface MatchCourse extends Pick<ResultatMatch, "matchId" | "journee" | "date" | "lieu" | "advClubId" | "butsMarques" | "butsEncaisses" | "issue"> {
  adversaire: string; points: number;
}
export interface Rival { clubId: string; nom: string; points: number[] }

const W = 1000, H = 250, G = 36, D = 60, HAUT = 16, BAS = 14;
const COULEUR = { V: "bg-win", N: "bg-draw", D: "bg-loss" } as const;
const ISSUE = { V: "victoire", N: "nul", D: "défaite" } as const;

/** Une courbe qui passe par chaque point sans jamais redescendre entre deux (tangentes horizontales). */
function trace(points: [number, number][]): string {
  return points.map(([x, y], i) => {
    if (i === 0) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const [px, py] = points[i - 1], m = (px + x) / 2;
    return `C${m.toFixed(1)} ${py.toFixed(1)} ${m.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join("");
}

export function CourseEnTete({ clubId, matchs, rival, aVenir }: {
  clubId: string; matchs: MatchCourse[]; rival: Rival | null; /** Libelle court des journees a jouer. */ aVenir: { id: string; journee: string }[];
}) {
  const [choisi, setChoisi] = useState(matchs.length - 1);
  const bande = useRef<HTMLDivElement>(null);
  // Sur petit ecran la bande defile : on l'ouvre sur les derniers matchs, pas sur ceux d'aout.
  useEffect(() => { if (bande.current) bande.current.scrollLeft = bande.current.scrollWidth; }, []);
  const sel = Math.min(choisi, matchs.length - 1);
  const m = matchs[sel];
  if (!m) return null;

  const n = Math.max(matchs.length, rival?.points.length ?? 0);
  const max = Math.max(3, ...matchs.map((x) => x.points), ...(rival?.points ?? []));
  const pas = max <= 12 ? 5 : max <= 35 ? 10 : 20;
  const x = (i: number) => G + (n > 1 ? (i / (n - 1)) * (W - G - D) : 0);
  const y = (v: number) => HAUT + (1 - v / max) * (H - HAUT - BAS);
  const nous = matchs.map((p, i) => [x(i), y(p.points)] as [number, number]);
  const eux = rival?.points.map((p, i) => [x(i), y(p)] as [number, number]) ?? [];
  const pointRival = rival?.points[sel];
  const ecart = pointRival === undefined ? null : pointRival - m.points;
  const jour = m.journee.replace(/\D/g, "");

  return (
    <section className="panel p-5" aria-labelledby="course-en-tete">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="course-en-tete" className="font-display text-xl font-bold text-ink">La course en tête</h2>
        <p className="text-sm text-muted" aria-live="polite">
          <Link href={`/matchs/${m.matchId}`} className="text-ink underline decoration-line2 underline-offset-4 hover:text-accent">
            {jour ? `J${jour}, ` : ""}{m.adversaire} {m.lieu === "Domicile" ? "à domicile" : "à l'extérieur"}, {m.butsMarques} à {m.butsEncaisses}
          </Link>
          . {m.points} point{m.points > 1 ? "s" : ""}
          {ecart !== null && rival && (ecart > 0 ? `, ${ecart} derrière ${rival.nom}` : ecart < 0 ? `, ${-ecart} devant ${rival.nom}` : `, à égalité avec ${rival.nom}`)}
        </p>
      </div>

      {matchs.length > 1 && (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto min-h-[130px] w-full" preserveAspectRatio="none" role="img"
            aria-label={`Points après chaque match : ${matchs.map((p) => p.points).join(", ")}${rival ? `. ${rival.nom} : ${rival.points.join(", ")}` : ""}`}>
            <defs>
              <linearGradient id="course-voile" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.28" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" />
              </linearGradient>
            </defs>
            {Array.from({ length: Math.floor(max / pas) + 1 }, (_, i) => i * pas).map((v) => (
              <line key={v} x1={G} x2={W - D} y1={y(v)} y2={y(v)} stroke="rgb(var(--line))" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={`${trace(nous)}L${nous[nous.length - 1][0]} ${y(0)}L${G} ${y(0)}Z`} fill="url(#course-voile)" />
            {eux.length > 1 && <path d={trace(eux)} fill="none" stroke="rgb(var(--faint))" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
            <path d={trace(nous)} fill="none" stroke="rgb(var(--accent))" strokeWidth="3.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <line x1={x(sel)} x2={x(sel)} y1={HAUT - 8} y2={y(0)} stroke="rgb(var(--faint))" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
          </svg>
          {/* Le texte, les points et les ecussons sont poses par-dessus : ils gardent leur taille quand la courbe s'etire. */}
          <div aria-hidden className="pointer-events-none absolute inset-0">
            {Array.from({ length: Math.floor(max / pas) + 1 }, (_, i) => i * pas).map((v) => (
              <span key={v} className="absolute left-0 -translate-y-1/2 text-[13px] tabular-nums text-muted" style={{ top: `${(y(v) / H) * 100}%` }}>{v}</span>
            ))}
            {pointRival !== undefined && <Point gauche={x(sel)} haut={y(pointRival)} classe="border-2 border-faint bg-panel" />}
            <Point gauche={x(sel)} haut={y(m.points)} classe="bg-accent ring-[3px] ring-panel" />
            <Ecussons clubId={clubId} nous={nous[nous.length - 1]} rival={rival && eux.length ? { clubId: rival.clubId, point: eux[eux.length - 1] } : null} />
          </div>
        </div>
      )}

      <div ref={bande} className="mt-4 overflow-x-auto pb-1">
        <ul className="flex gap-1">
          {matchs.map((p, i) => {
            const j = p.journee.replace(/\D/g, "");
            return (
              <li key={p.matchId} className="min-w-[42px] max-w-[72px] flex-1">
                <button type="button" aria-pressed={i === sel} onClick={() => setChoisi(i)}
                  aria-label={`${j ? `Journée ${j}, ` : ""}${p.adversaire}, ${p.butsMarques} à ${p.butsEncaisses}, ${ISSUE[p.issue]}`}
                  className={`flex w-full flex-col items-center gap-1 rounded-lg border py-1.5 transition-colors ${i === sel ? "border-muted bg-panel" : "border-transparent bg-panel3 hover:border-line2"}`}>
                  <ClubBadge clubId={p.advClubId} size={24} />
                  <span className="font-display text-sm font-semibold leading-4 tabular-nums text-ink">{p.butsMarques}-{p.butsEncaisses}</span>
                  <span className={`h-1 w-4 rounded-sm ${COULEUR[p.issue]}`} />
                </button>
              </li>
            );
          })}
          {aVenir.map((a) => (
            <li key={a.id} className="min-w-[42px] max-w-[72px] flex-1">
              <Link href={`/matchs/${a.id}`} aria-label={`Journée ${a.journee}, à venir`}
                className="grid h-full min-h-[62px] place-items-center rounded-lg border border-dashed border-line2 font-display text-sm font-medium text-muted hover:text-ink">{a.journee}</Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Point({ gauche, haut, classe }: { gauche: number; haut: number; classe: string }) {
  return <span className={`absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${classe}`} style={{ left: `${(gauche / W) * 100}%`, top: `${(haut / H) * 100}%` }} />;
}

/** Les deux ecussons au bout des courbes, ecartes quand les courbes finissent au meme endroit. */
function Ecussons({ clubId, nous, rival }: { clubId: string; nous: [number, number]; rival: { clubId: string; point: [number, number] } | null }) {
  const MIN = 30;
  let a = nous[1], b = rival?.point[1] ?? 0;
  if (rival && Math.abs(a - b) < MIN) {
    const milieu = Math.min(Math.max((a + b) / 2, MIN / 2 + 8), H - MIN / 2 - 8), s = a >= b ? 1 : -1;
    a = milieu + (s * MIN) / 2; b = milieu - (s * MIN) / 2;
  }
  const pose = (haut: number) => ({ right: 4, top: `${(haut / H) * 100}%` });
  return (
    <>
      <span className="absolute -translate-y-1/2 max-sm:hidden" style={pose(a)}><ClubBadge clubId={clubId} size={22} /></span>
      {rival && <span className="absolute -translate-y-1/2 max-sm:hidden" style={pose(b)}><ClubBadge clubId={rival.clubId} size={22} /></span>}
    </>
  );
}
