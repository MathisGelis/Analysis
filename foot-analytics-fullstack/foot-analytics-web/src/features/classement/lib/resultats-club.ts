// src/features/classement/lib/resultats-club.ts
//
// Les matchs derriere un nombre du classement : au survol des V, N ou D d'un club, la liste de ses matchs joues qui ont fini
// par une victoire, un nul ou une defaite, le plus recent d'abord. Fonctions pures, sur les matchs du championnat deja
// charges par la page : aucun appel de plus.

import { estMatchJoue } from "@/features/matchs/lib/match-joue";
import type { Match } from "@/shared/lib/types";

export type TypeResultat = "v" | "n" | "d";

export type MatchResultat = Pick<Match, "id" | "clubDom" | "clubExt" | "scoreDom" | "scoreExt" | "statut" | "date">;

export interface ResultatClub {
  matchId: string;
  adversaireId: string;
  /** Buts marques par le club. */
  pour: number;
  /** Buts encaisses par le club. */
  contre: number;
  type: TypeResultat;
}

const typeDe = (pour: number, contre: number): TypeResultat => (pour > contre ? "v" : pour === contre ? "n" : "d");

/**
 * Les matchs joues du club qui ont fini par `type` (victoire, nul ou defaite), le plus recent d'abord (sans date : en dernier).
 * Un match programme, annule, reporte, ou sans score n'est jamais compte (meme regle que le classement).
 */
export function resultatsDuClub(clubId: string, matchs: readonly MatchResultat[], type: TypeResultat): ResultatClub[] {
  const liste: (ResultatClub & { date: string | null })[] = [];
  for (const m of matchs) {
    if (!estMatchJoue(m) || m.scoreDom == null || m.scoreExt == null) continue;
    const dom = m.clubDom === clubId;
    if (!dom && m.clubExt !== clubId) continue;
    const pour = dom ? m.scoreDom : m.scoreExt;
    const contre = dom ? m.scoreExt : m.scoreDom;
    if (typeDe(pour, contre) !== type) continue;
    liste.push({ matchId: m.id, adversaireId: dom ? m.clubExt : m.clubDom, pour, contre, type, date: m.date ?? null });
  }
  liste.sort((a, b) => {
    if (a.date !== b.date) return a.date === null ? 1 : b.date === null ? -1 : b.date.localeCompare(a.date);
    return a.matchId.localeCompare(b.matchId);
  });
  return liste.map(({ date: _d, ...r }) => r);
}
