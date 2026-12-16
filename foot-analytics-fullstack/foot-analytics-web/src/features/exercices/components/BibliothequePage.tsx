// src/features/exercices/components/BibliothequePage.tsx
//
// Route /entrainements/bibliotheque : les exercices (exemples fournis + ceux du club), lus cote serveur. La bibliotheque s'ouvre
// filtree sur la categorie de l'equipe choisie.

import { api } from "@/shared/lib/api";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";

import { categorieExercicePour } from "../lib/categorie-equipe";
import { Bibliotheque } from "./Bibliotheque";

export default async function BibliothequePage() {
  const [exercices, referentiel, equipes, saisons, matchs] = await Promise.all([
    api.exercices(), api.referentielExercices(), api.equipes(), api.saisons(), api.matchs(),
  ]);
  const { equipe } = await resolveEquipePropre({ equipes, saisons, matchs });
  const categorie = categorieExercicePour(equipe?.categorie, referentiel.categories);
  return <Bibliotheque exercices={exercices} referentiel={referentiel} categorieInitiale={categorie} />;
}
