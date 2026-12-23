import { describe, expect, it, vi } from "vitest";

import { reconstruireApresImport, reconstruireSiAdmin } from "@/features/fmi/lib/reconstruire-si-admin";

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

describe("reconstruction a la fin d'un lot d'imports", () => {
  it.each([["admin", 0, 1], ["admin", 2, 1], ["referent", 2, 1], ["user", 1, 1], ["referent", 0, 0], ["user", 0, 0]])(
    "role %s, %i feuille(s) entree(s) : %i requete", async (role, feuilles, appels) => {
      const rebuild = vi.fn().mockResolvedValue(resultat);
      await reconstruireApresImport({ role }, feuilles, rebuild);
      expect(rebuild).toHaveBeenCalledTimes(appels);
    });

  it("sans utilisateur, aucune requete", async () => {
    const rebuild = vi.fn();
    expect(await reconstruireApresImport(null, 3, rebuild)).toBeNull();
    expect(rebuild).not.toHaveBeenCalled();
  });
});
