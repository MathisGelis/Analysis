// Route /rapports/prematch/[clubId]. Fermee sur une saison passee : il n'y a pas de prochain match a preparer.

import RapportPrematch from "@/features/prematch/components/RapportPrematchPage";
import { GardePage } from "@/features/shell/components/GardePage";

export const metadata = { title: "Rapport pré-match · Foot Analytics" };

export default function Route(props: React.ComponentProps<typeof RapportPrematch>) {
  return <GardePage chemin="/rapports/prematch" page="Rapport pré-match"><RapportPrematch {...props} /></GardePage>;
}
