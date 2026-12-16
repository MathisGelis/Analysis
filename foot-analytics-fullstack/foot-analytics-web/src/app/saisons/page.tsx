// Route /saisons, reservee a l'administrateur (les ecritures sont de toute facon refusees par l'API).

import SaisonsPage from "@/features/saisons/components/SaisonsPage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Saisons · Foot Analytics" };

export default function Route() {
  return <GardePage chemin="/saisons" page="Saisons"><SaisonsPage /></GardePage>;
}
