// src/features/exercices/lib/categorie-equipe.ts
//
// La categorie d'exercice qui correspond a une equipe : « Seniors » -> Seniors, « U15 » -> U14-U15, « U20 » -> U18-U19. Sert a
// ouvrir la bibliotheque deja filtree sur l'equipe choisie. Aucune correspondance : pas de filtre.

/** @param categories les categories du referentiel, dans leur ordre (U6-U7 ... Seniors, Veterans) */
export function categorieExercicePour(categorieEquipe: string | null | undefined, categories: readonly string[]): string | null {
  const brut = (categorieEquipe ?? "").trim();
  if (!brut) return null;
  const direct = categories.find((c) => c.toLowerCase() === brut.toLowerCase());
  if (direct) return direct;
  const sansAccent = brut.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (sansAccent.startsWith("senior")) return categories.find((c) => c.toLowerCase() === "seniors") ?? null;
  if (sansAccent.startsWith("veteran")) return categories.find((c) => c.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().startsWith("veteran")) ?? null;
  const age = /^u\s*-?\s*(\d{1,2})/i.exec(brut);
  if (!age) return null;
  const n = Number(age[1]);
  const tranches = categories.flatMap((c) => {
    const m = /^U(\d+)-U(\d+)$/.exec(c);
    return m ? [{ c, max: Number(m[2]) }] : [];
  });
  // Une equipe « U15 » vise les joueurs de moins de 15 ans : la tranche dont la borne haute est la plus proche au-dessus.
  return (tranches.find((t) => t.max >= n) ?? tranches.at(-1))?.c ?? null;
}
