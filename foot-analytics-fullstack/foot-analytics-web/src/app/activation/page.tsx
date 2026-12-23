// src/app/activation/page.tsx
//
// Route publique /activation#<jeton> : la personne invitee choisit son mot de passe. Le jeton est dans le fragment : le navigateur ne
// l'envoie jamais au serveur en ouvrant la page, il n'apparait donc dans aucun journal.

import { ActivationPage } from "@/features/auth/components/ActivationPage";

export const metadata = { title: "Activer mon compte · Foot Analytics", robots: { index: false, follow: false } };

export default function Route() {
  return <ActivationPage />;
}
