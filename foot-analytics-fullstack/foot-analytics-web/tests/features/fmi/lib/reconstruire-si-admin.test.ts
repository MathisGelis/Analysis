import { describe, expect, it, vi } from "vitest";

import { reconstruireSiAdmin } from "@/features/fmi/lib/reconstruire-si-admin";

const resultat = { id: "t1", statut: "terminee" as const, resultat: { ok: true }, erreur: null };

describe("reconstruction reservee aux administrateurs (cote front)", () => {
  it("un administrateur lance la reconstruction et recoit son resultat", async () => {
    const rebuild = vi.fn().mockResolvedValue(resultat);
    expect(await reconstruireSiAdmin({ role: "admin" }, rebuild)).toEqual(resultat);
    expect(rebuild).toHaveBeenCalledTimes(1);
  });

  it.each([["referent"], ["user"], [undefined]])("le role %s n'envoie aucune requete et ne leve pas d'erreur", async (role) => {
    const rebuild = vi.fn().mockResolvedValue(resultat);
    await expect(reconstruireSiAdmin({ role }, rebuild)).resolves.toBeNull();
    expect(rebuild).not.toHaveBeenCalled();
  });

  it.each([[null], [undefined]])("sans utilisateur (%s) aucune requete n'est envoyee", async (u) => {
    const rebuild = vi.fn();
    await expect(reconstruireSiAdmin(u, rebuild)).resolves.toBeNull();
    expect(rebuild).not.toHaveBeenCalled();
  });
});
