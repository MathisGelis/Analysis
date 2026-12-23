// src/app/activation/[jeton]/page.tsx
//
// Route publique /activation/[jeton] : la personne invitee choisit son mot de passe. Ouvrir la page ne consomme pas le lien.

import { ActivationPage } from "@/features/auth/components/ActivationPage";

export const metadata = { title: "Activer mon compte · Foot Analytics", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function Route({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  return <ActivationPage jeton={jeton} />;
}
