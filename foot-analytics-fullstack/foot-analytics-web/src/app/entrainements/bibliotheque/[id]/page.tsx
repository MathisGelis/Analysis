// src/app/entrainements/bibliotheque/[id]/page.tsx
//
// Route /entrainements/bibliotheque/[id] : la fiche d'un exercice.

import ExercicePage from "@/features/exercices/components/ExercicePage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Exercice · Foot Analytics" };

export default function Route(props: { params: Promise<{ id: string }> }) {
  return <GardePage chemin="/entrainements/bibliotheque" page="Bibliothèque d'exercices"><ExercicePage params={props.params} /></GardePage>;
}
