// src/features/dashboard/lib/course.ts
//
// La course en tete : les points cumules de mon equipe match apres match, face a ceux du premier. Fonctions pures.

import type { ResultatMatch } from "@/features/matchs/lib/matchs-equipe";
import type { Issue } from "@/shared/lib/types";

export const pointsDe = (issue: Issue): number => (issue === "V" ? 3 : issue === "N" ? 1 : 0);

/** Points cumules apres chaque match. */
export function pointsCumules(resultats: readonly Pick<ResultatMatch, "issue">[]): number[] {
  let total = 0;
  return resultats.map((r) => (total += pointsDe(r.issue)));
}

/**
 * La courbe du rival, si elle est juste : elle doit arriver aux points du classement. Des feuilles manquantes la feraient mentir,
 * dans ce cas on ne la trace pas.
 */
export function courbeRival(resultats: readonly Pick<ResultatMatch, "issue">[], pointsClassement: number): number[] | null {
  const c = pointsCumules(resultats);
  return c.length > 1 && c[c.length - 1] === pointsClassement ? c : null;
}

/** La serie en cours : l'issue du dernier match et le nombre de matchs de suite. */
export function serieEnCours(resultats: readonly Pick<ResultatMatch, "issue">[]): { issue: Issue; longueur: number } | null {
  const derniere = resultats[resultats.length - 1]?.issue;
  if (!derniere) return null;
  let longueur = 0;
  for (let i = resultats.length - 1; i >= 0 && resultats[i].issue === derniere; i--) longueur++;
  return { issue: derniere, longueur };
}

const NOMS: Record<Issue, [string, string]> = { V: ["victoire", "victoires"], N: ["nul", "nuls"], D: ["défaite", "défaites"] };
export const libelleSerieIssue = (issue: Issue, n: number): string => (n > 1 ? `${NOMS[issue][1]} de suite` : NOMS[issue][0]);

/** Nombre de jours entiers d'ici a une date (minuit local) ; null si elle est illisible. */
export function joursAvant(timestamp: number, aujourdhui: Date = new Date()): number | null {
  if (!timestamp) return null;
  const minuit = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate()).getTime();
  return Math.round((timestamp - minuit) / 86_400_000);
}
