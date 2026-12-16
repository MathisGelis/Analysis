"use client";
// Utilisable dans un Server Component : seul ce petit morceau lit le contexte des clubs.

import { useClub } from "@/features/clubs/lib/clubs-context";

export function ClubNom({ clubId }: { clubId: string | null | undefined }) {
  const club = useClub(clubId);
  return <>{club?.nom ?? "Club inconnu"}</>;
}
