// src/features/joueurs/components/MinutesParMatch.tsx
//
// Le temps de jeu du joueur match apres match : une colonne par feuille, pleine s'il a commence, en contour s'il est entre en jeu.

import Link from "next/link";

import type { MatchJoue } from "@/shared/lib/types";

/** `matchs` : du plus ancien au plus recent. */
export function MinutesParMatch({ matchs, nomClub }: { matchs: MatchJoue[]; nomClub: (id: string) => string }) {
  const max = Math.max(90, ...matchs.map((m) => m.minutes));
  return (
    <div className="overflow-x-auto">
      <ul className="flex h-[164px] items-end gap-1.5" aria-label="Minutes par match">
        {matchs.map((m) => {
          const jour = m.journee?.replace(/\D/g, "");
          return (
            <li key={m.matchId} className="h-full min-w-[26px] max-w-[52px] flex-1">
              <Link href={`/matchs/${m.matchId}`} className="group flex h-full flex-col items-center justify-end gap-1 text-[13px] tabular-nums text-muted"
                title={`${nomClub(m.adversaireId)}, ${m.scoreEquipe}-${m.scoreAdversaire}`}
                aria-label={`${m.journee ? `Journée ${jour || m.journee}, ` : ""}${nomClub(m.adversaireId)} : ${m.minutes} minutes, ${m.titulaire ? "titulaire" : "remplaçant"}`}>
                <span aria-hidden>{m.minutes}</span>
                <span aria-hidden className={`w-full rounded-t transition-opacity group-hover:opacity-80 ${m.titulaire ? "bg-muted" : "bg-panel3 ring-1 ring-inset ring-line2"}`}
                  style={{ height: `${Math.max(2, (m.minutes / max) * 112)}px` }} />
                <span aria-hidden>{jour ? `J${jour}` : "–"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
