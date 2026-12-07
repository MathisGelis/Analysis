// src/features/fmi/lib/reconstruire-si-admin.ts
//
// POST /derivation/rebuild/tache est reserve aux administrateurs (403 sinon) : les autres comptes n'envoient aucune requete.

import { api } from "@/shared/lib/api";
import { useUtilisateur } from "@/features/auth/lib/session-context";

/** Lance la reconstruction si l'utilisateur est administrateur ; sinon ne fait rien et renvoie null. */
export async function reconstruireSiAdmin(
  utilisateur: { role?: string } | null | undefined,
  rebuild: () => ReturnType<typeof api.rebuildDerivation> = api.rebuildDerivation,
) {
  if (utilisateur?.role !== "admin") return null;
  return rebuild();
}

/** Hook : [estAdmin, reconstruire]. */
export function useReconstruction() {
  const utilisateur = useUtilisateur();
  return {
    estAdmin: utilisateur?.role === "admin",
    reconstruire: () => reconstruireSiAdmin(utilisateur),
  };
}
