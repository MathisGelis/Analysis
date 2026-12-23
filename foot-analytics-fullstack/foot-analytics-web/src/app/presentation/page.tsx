// src/app/presentation/page.tsx
//
// Page commerciale publique (sans connexion) : ce que l'application fait pour un club qui ne l'a jamais vue.
// Clubs et joueurs inventes, aucun traceur, aucun formulaire, aucun appel a l'API.

import { PresentationPage } from "@/features/presentation/components/PresentationPage";
import { contactCommercial } from "@/features/presentation/lib/contact";

export const metadata = {
  title: "Foot Analytics pour les clubs amateurs",
  description: "La feuille de match est lue pour vous : compositions, temps de jeu, remplacements et cartons, pour tout le staff.",
};

export default function Presentation() {
  return <PresentationPage contact={contactCommercial()} />;
}
