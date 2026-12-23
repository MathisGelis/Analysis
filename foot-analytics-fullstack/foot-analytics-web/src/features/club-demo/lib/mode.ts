// src/features/club-demo/lib/mode.ts
//
// Ce site montre-t-il le club fictif ? Lu cote serveur seulement. La variable seule ne suffit pas : l'API doit le confirmer, sinon une
// variable posee par erreur sur le vrai site annoncerait que de vraies donnees sont inventees.

import { COOKIE_ACCES, urlApi } from "@/features/auth/lib/session-serveur";

export const modeDemo = (env: Record<string, string | undefined> = process.env): boolean => env.MODE_DEMO === "true";

export async function demoConfirmee(): Promise<boolean> {
  if (!modeDemo()) return false;
  const { cookies } = await import("next/headers");
  const jeton = (await cookies()).get(COOKIE_ACCES)?.value;
  if (!jeton) return false;
  try {
    return (await fetch(`${urlApi()}/demo`, { headers: { Authorization: `Bearer ${jeton}` }, cache: "no-store" })).ok;
  } catch {
    return false;
  }
}
