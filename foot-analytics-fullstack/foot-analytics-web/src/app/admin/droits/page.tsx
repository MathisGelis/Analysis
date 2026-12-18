// src/app/admin/droits/page.tsx
//
// Route /admin/droits : exercice des droits des personnes (acces, portabilite, effacement), reserve a l'administrateur
// (voir features/shell/lib/acces-pages.ts).

import DroitsPage from "@/features/droits/components/DroitsPage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Droits des personnes · Foot Analytics" };

export default function Route() {
  return <GardePage chemin="/admin/droits" page="Droits des personnes"><DroitsPage /></GardePage>;
}
