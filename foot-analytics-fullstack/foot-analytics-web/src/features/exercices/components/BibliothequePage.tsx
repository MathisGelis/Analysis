// src/features/exercices/components/BibliothequePage.tsx
//
// Route /entrainements/bibliotheque : les exercices (exemples fournis + ceux du club), lus cote serveur.

import { api } from "@/shared/lib/api";

import { Bibliotheque } from "./Bibliotheque";

export default async function BibliothequePage() {
  const [exercices, referentiel] = await Promise.all([api.exercices(), api.referentielExercices()]);
  return <Bibliotheque exercices={exercices} referentiel={referentiel} />;
}
