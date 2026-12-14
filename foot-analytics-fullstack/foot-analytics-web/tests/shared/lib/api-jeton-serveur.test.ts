import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Cookie du jeton d'acces de la requete en cours, change d'une requete a l'autre.
let jeton = "JETON_A";
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: jeton }) }) }));

// React.cache simule : une memoisation par cle d'arguments, videe entre deux « requetes de page » (comme le fait React par requete RSC).
const memo = new Map<string, unknown>();
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <A extends unknown[], R>(f: (...a: A) => R) => (...a: A): R => {
    const cle = JSON.stringify(a);
    if (!memo.has(cle)) memo.set(cle, f(...a));
    return memo.get(cle) as R;
  },
}));

import { api } from "@/shared/lib/api";

describe("lectures serveur : jamais le jeton d'un autre compte", () => {
  const vus: string[] = [];
  // Premier appel a part : il charge les modules (imports dynamiques) ; deux premiers appels simultanes les chargeraient en course.
  beforeAll(async () => {
    vi.stubGlobal("fetch", async () => new Response("[]", { status: 200 }));
    await api.arbitres();
  });
  beforeEach(() => {
    memo.clear();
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

  it("dans une meme requete de page, deux lectures identiques ne font qu'un appel", async () => {
    jeton = "JETON_A";
    await api.arbitres();
    await api.arbitres();
    expect(vus).toEqual(["Bearer JETON_A"]);
  });

  it("meme URL, autre compte, meme memoisation : le jeton fait partie de la cle", async () => {
    jeton = "JETON_A";
    await api.arbitres();
    jeton = "JETON_B";
    await api.arbitres();
    expect(vus).toEqual(["Bearer JETON_A", "Bearer JETON_B"]);
  });
});
