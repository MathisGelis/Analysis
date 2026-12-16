// Route /entrainements. Fermee sur une saison passee.

import EntrainementsPage from "@/features/entrainements/components/EntrainementsPage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Entraînements · Foot Analytics" };

export default function Route() {
  return <GardePage chemin="/entrainements" page="Entraînements"><EntrainementsPage /></GardePage>;
}
