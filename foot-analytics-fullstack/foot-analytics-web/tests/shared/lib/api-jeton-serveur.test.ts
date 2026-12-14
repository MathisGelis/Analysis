import { beforeEach, describe, expect, it, vi } from "vitest";

// Cookie du jeton d'acces de la requete en cours, change d'une requete a l'autre.
let jeton = "JETON_A";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: jeton }) }) }));

import { api } from "@/shared/lib/api";

describe("lectures serveur : jamais le jeton d'un autre compte", () => {
  const vus: string[] = [];
  beforeEach(() => {
    vus.length = 0;
    vi.stubGlobal("fetch", async (_u: unknown, init?: { headers?: Record<string, string> }) => {
      vus.push(init?.headers?.authorization ?? "(aucun)");
      return new Response("[]", { status: 200 });
    });
  });

  it("chaque lecture porte le jeton de SA requete, pas celui du premier appel du processus", async () => {
    jeton = "JETON_A";
    await api.arbitres();
    jeton = "JETON_B";
    await api.arbitres();
    expect(vus).toEqual(["Bearer JETON_A", "Bearer JETON_B"]);
  });
});
