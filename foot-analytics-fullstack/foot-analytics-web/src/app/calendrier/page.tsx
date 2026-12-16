// Route /calendrier. Fermee sur une saison passee.

import CalendrierPage from "@/features/calendrier/components/CalendrierPage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Calendrier · Foot Analytics" };

export default function Route() {
  return <GardePage chemin="/calendrier" page="Calendrier"><CalendrierPage /></GardePage>;
}
