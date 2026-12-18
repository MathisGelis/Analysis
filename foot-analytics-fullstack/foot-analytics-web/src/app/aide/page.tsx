// src/app/aide/page.tsx
//
// Route /aide : la page vit dans features/aide. Reservee aux comptes connectes (middleware).

import AidePage from "@/features/aide/components/AidePage";

export const metadata = { title: "Aide · Foot Analytics" };

export default function Route() {
  return <AidePage />;
}
