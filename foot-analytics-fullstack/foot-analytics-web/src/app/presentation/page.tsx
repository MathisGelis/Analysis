// src/app/presentation/page.tsx
//
// Page commerciale publique (sans connexion) : ce que l'application fait pour un club qui ne l'a jamais vue.
// Clubs et joueurs inventes, aucun traceur, aucun formulaire, aucun appel a l'API.

import type { Metadata } from "next";

import { PresentationPage } from "@/features/presentation/components/PresentationPage";
import { contactCommercial } from "@/features/presentation/lib/contact";
import { adresseDuSite } from "@/features/presentation/lib/site";

const TITRE = "Foot Analytics, le logiciel du staff de football amateur";
const DESCRIPTION =
  "Déposez la feuille de match FMI : compositions, temps de jeu et cartons sont lus pour vous. Effectif, entraînements, adversaire et composition au même endroit.";

/** La seule page indexee (voir aussi next.config.mjs et robots.txt) : titre, adresse de reference et apercu des liens partages. */
export function generateMetadata(): Metadata {
  return {
    metadataBase: adresseDuSite(),
    title: TITRE,
    description: DESCRIPTION,
    robots: { index: true, follow: true, nocache: false },
    alternates: { canonical: "/presentation" },
    openGraph: {
      type: "website", locale: "fr_FR", siteName: "Foot Analytics", url: "/presentation", title: TITRE, description: DESCRIPTION,
      images: [{ url: "/assets/presentation.jpg", width: 1200, height: 630, alt: "Un stade municipal au crépuscule et une équipe en place" }],
    },
    twitter: { card: "summary_large_image" },
  };
}

export default function Presentation() {
  return <PresentationPage contact={contactCommercial()} />;
}
