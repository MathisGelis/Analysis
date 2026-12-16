// src/features/exercices/components/ExercicePage.tsx
//
// Routes /entrainements/bibliotheque/nouveau et /entrainements/bibliotheque/[id] : la fiche d'un exercice, lue cote serveur.

import { notFound } from "next/navigation";

import { api } from "@/shared/lib/api";

import { ExerciceEditeur } from "./ExerciceEditeur";

export async function NouvelExercicePage() {
  const referentiel = await api.referentielExercices();
  return <ExerciceEditeur referentiel={referentiel} />;
}

export default async function ExercicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [exercice, referentiel] = await Promise.all([api.exercice(id), api.referentielExercices()]);
  if (!exercice) notFound();
  return <ExerciceEditeur exercice={exercice} referentiel={referentiel} />;
}
