// src/app/entrainements/bibliotheque/nouveau/page.tsx
//
// Route /entrainements/bibliotheque/nouveau : creation d'un exercice.

import { NouvelExercicePage } from "@/features/exercices/components/ExercicePage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Nouvel exercice · Foot Analytics" };

export default function Route() {
  return <GardePage chemin="/entrainements/bibliotheque" page="Bibliothèque d'exercices"><NouvelExercicePage /></GardePage>;
}
