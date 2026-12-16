// Route /admin/ia, reservee a l'administrateur.

import IaPage from "@/features/ia/components/IaPage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "IA · Foot Analytics" };

export default function Route() {
  return <GardePage chemin="/admin/ia" page="Intelligence artificielle"><IaPage /></GardePage>;
}
