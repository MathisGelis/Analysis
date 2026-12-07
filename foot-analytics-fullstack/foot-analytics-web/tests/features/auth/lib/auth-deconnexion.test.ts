import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deconnecter } from "@/features/auth/lib/auth";
import { STORAGE_KEY } from "@/features/fmi/lib/import-store";

describe("deconnecter : la liste d'imports FMI est effacee", () => {
  const session = new Map<string, string>();
  const local = { removeItem: vi.fn() };
  const win = { location: { href: "" } };

  beforeEach(() => {
    session.clear();
    session.set(STORAGE_KEY, JSON.stringify({ owner: "u1", items: [] }));
    vi.stubGlobal("window", win);
    vi.stubGlobal("sessionStorage", { removeItem: (k: string) => session.delete(k) });
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true })));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("la cle litterale de auth.ts est celle du store", async () => {
    expect(STORAGE_KEY).toBe("fa:fmi-imports:v1");
    await deconnecter();
    expect(session.has(STORAGE_KEY)).toBe(false);
    expect(win.location.href).toBe("/login");
  });

  it("la cle est effacee meme si l'appel de deconnexion echoue", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("reseau"); }));
    await expect(deconnecter(true)).rejects.toThrow("reseau");
    expect(session.has(STORAGE_KEY)).toBe(false);
  });
});
