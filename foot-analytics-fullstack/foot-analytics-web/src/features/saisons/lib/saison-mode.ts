// Position de la saison consultee par rapport a la saison active ; decide si une page est editable. Active et future
// (saison a preparer) : editable. Passee : consultation seule, on ne reecrit pas l'histoire. Inconnue (pas de saison
// choisie ou pas de saison active) : rien n'est bloque.

import type { Saison } from "@/shared/lib/types";

export type ModeSaison = "active" | "future" | "passee" | "inconnue";

export function modeSaison(
  choisie: Pick<Saison, "id" | "anneeDebut" | "actif"> | null | undefined,
  active: Pick<Saison, "id" | "anneeDebut"> | null | undefined,
): ModeSaison {
  if (!choisie || !active) return "inconnue";
  if (choisie.id === active.id || choisie.actif) return "active";
  return choisie.anneeDebut > active.anneeDebut ? "future" : "passee";
}

/** Les ecritures ne sont refusees que sur une saison passee. */
export const estLectureSeule = (mode: ModeSaison): boolean => mode === "passee";
