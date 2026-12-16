// src/app/entrainements/semaine/page.tsx
//
// Route /entrainements/semaine : la page vit dans features/exercices. Fermee sur une saison passee, comme /entrainements
// (voir features/shell/lib/acces-pages.ts).

import SemainePage from "@/features/exercices/components/SemainePage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Semaine d'entraînement · Foot Analytics" };

export default function Route(props: { searchParams: Promise<{ semaine?: string }> }) {
  return <GardePage chemin="/entrainements/semaine" page="Semaine d'entraînement"><SemainePage searchParams={props.searchParams} /></GardePage>;
}
