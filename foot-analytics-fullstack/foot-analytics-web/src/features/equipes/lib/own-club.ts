// Club "proprietaire" (celui que le coach entraine), cote serveur : le clubId du jeton pour un non-admin
// (non contournable par le cookie), sinon le cookie ownClubId, sinon le club par defaut.
// Serveur uniquement ; cote Client Component : `useOwnClubId()`.

import { cookies } from "next/headers";

import { getCurrentUserServer } from "@/features/auth/lib/auth";

import { DEFAULT_OWN_CLUB_ID } from "./club-defaut";

export async function getOwnClubIdServer(): Promise<string> {
  const payload = await getCurrentUserServer();
  if (payload && payload.role !== "admin" && payload.clubId) return payload.clubId;
  return (await cookies()).get("ownClubId")?.value ?? DEFAULT_OWN_CLUB_ID;
}
