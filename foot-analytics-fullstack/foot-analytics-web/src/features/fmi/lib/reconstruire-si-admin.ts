// src/features/fmi/lib/reconstruire-si-admin.ts
//
// POST /derivation/rebuild/tache est ouvert aux administrateurs, et a un compte qui vient d'importer des feuilles (403 sinon) :
// dans les autres cas, aucune requete n'est envoyee.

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

/** A la fin d'un lot d'imports : tout compte recalcule si au moins une feuille est entree. */
export async function reconstruireApresImport(
  utilisateur: { role?: string } | null | undefined,
  feuillesImportees: number,
  rebuild: () => ReturnType<typeof api.rebuildDerivation> = api.rebuildDerivation,
) {
  return utilisateur && feuillesImportees > 0 ? rebuild() : reconstruireSiAdmin(utilisateur, rebuild);
}

/** Hook : [estAdmin, reconstruire]. */
export function useReconstruction() {
  const utilisateur = useUtilisateur();
  return {
    estAdmin: utilisateur?.role === "admin",
    reconstruire: () => reconstruireSiAdmin(utilisateur),
  };
}
