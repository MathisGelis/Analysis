// src/app/entrainements/bibliotheque/page.tsx
//
// Route /entrainements/bibliotheque : la page vit dans features/exercices. Fermee sur une saison passee, comme /entrainements
// (voir features/shell/lib/acces-pages.ts).

import BibliothequePage from "@/features/exercices/components/BibliothequePage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Bibliothèque d'exercices · Foot Analytics" };

export default function Route() {
  return <GardePage chemin="/entrainements/bibliotheque" page="Bibliothèque d'exercices"><BibliothequePage /></GardePage>;
}
