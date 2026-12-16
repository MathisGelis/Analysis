// src/app/entrainements/bibliotheque/not-found.tsx
//
// Affichee quand une fiche appelle notFound() : exercice inconnu, supprime, ou d'un autre club.

import { PageIntrouvable } from "@/features/shell/components/PageIntrouvable";

export const metadata = { title: "Exercice introuvable · Foot Analytics" };

export default function NonTrouve() {
  return (
    <PageIntrouvable
      section="Exercice"
      titre="Exercice introuvable"
      message="Cet exercice n'existe pas (ou plus) dans la bibliothèque, ou il appartient à un autre club."
      retour={{ href: "/entrainements/bibliotheque", libelle: "Retour à la bibliothèque" }}
    />
  );
}
