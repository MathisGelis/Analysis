import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "@/shared/lib/api";

const reponse = (statut: number, corps: unknown = null) =>
  new Response(corps === null ? null : JSON.stringify(corps), { status: statut });

describe("lectures : reprise sur echec passager", () => {
  const fetchMock = vi.fn();

  // Premier appel en temps reel : il charge les modules (next/headers, react) dont l'import dynamique n'avance pas sous horloge simulee.
  beforeAll(async () => {
    vi.stubGlobal("fetch", async () => reponse(200, []));
    await api.arbitres();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("un 502 puis une reponse valide : les vraies donnees, pas une liste vide", async () => {
    fetchMock.mockResolvedValueOnce(reponse(502)).mockResolvedValueOnce(reponse(200, [{ id: "a1", nom: "Arbitre" }]));
    const p = api.arbitres();
    await vi.advanceTimersByTimeAsync(5000);
    expect(await p).toEqual([{ id: "a1", nom: "Arbitre" }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("une coupure reseau est retentee", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(reponse(200, []));
    const p = api.arbitres();
    await vi.advanceTimersByTimeAsync(5000);
    expect(await p).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("en production, une panne persistante leve l'erreur au lieu de rendre « aucune donnee »", async () => {
    fetchMock.mockImplementation(async () => reponse(503));
    const p = api.arbitres().then(() => "ok", (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(10000);
    expect(await p).toMatch(/API 503/);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("un refus deterministe (403) n'est pas rejoue et garde son repli", async () => {
    fetchMock.mockImplementation(async () => reponse(403, { message: "Interdit" }));
    expect(await api.arbitres()).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("hors production, le repli de demo reste disponible apres une panne", async () => {
    vi.stubEnv("NODE_ENV", "development");
    fetchMock.mockImplementation(async () => reponse(503));
    const p = api.arbitres();
    await vi.advanceTimersByTimeAsync(10000);
    expect(await p).toEqual([]);
  });
});
