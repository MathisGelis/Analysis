// Fair-play points over HTTP: the table of a league, saving the counts by hand, and who may read or write it.

import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("fair-play points: routes", () => {
  let t: AppTest;
  let m: Monde;
  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterAll(() => t.fermer());

  const referent = () => t.compte({ login: `FP${Math.random().toString(36).slice(2, 7)}`, role: "referent", clubId: m.ol.id });
  const url = (equipeId: string) => `/fair-play/equipes/${equipeId}`;

  it("lists the teams of the league with zero counts at first, mine flagged", async () => {
    const ref = await referent();
    const r = await t.appel(ref)("GET", url(m.sen26.id));
    expect(r.statut).toBe(200);
    expect(r.corps.durees).toHaveLength(6);
    expect(r.corps.poids).toEqual([2, 4, 5, 6, 8, 10]);
    // Same season, competition and pool: my team and the neighbour club, not the U20 or other seasons.
    expect(r.corps.lignes.map((l: any) => l.equipeId).sort()).toEqual([m.sen26.id, m.mionsSen26.id].sort());
    expect(r.corps.lignes.every((l: any) => l.total === 0 && l.pointsPerdus === 0)).toBe(true);
    expect(r.corps.lignes.filter((l: any) => l.mienne).map((l: any) => l.equipeId)).toEqual([m.sen26.id]);
  });

  it("saves the counts and returns the total and the points lost, then reads them back", async () => {
    const ref = await referent();
    const appeler = t.appel(ref);
    const r = await appeler("PUT", url(m.sen26.id), {
      lignes: [
        { equipeId: m.sen26.id, sanctions: [3, 1, 0, 0, 0, 0] },
        { equipeId: m.mionsSen26.id, sanctions: [0, 0, 0, 0, 4, 1] },
      ],
    });
    expect(r.statut).toBe(200);
    const par = Object.fromEntries(r.corps.lignes.map((l: any) => [l.equipeId, l]));
    expect(par[m.sen26.id]).toMatchObject({ total: 10, pointsPerdus: 0, sanctions: [3, 1, 0, 0, 0, 0] });
    expect(par[m.mionsSen26.id]).toMatchObject({ total: 42, pointsPerdus: 1 });
    expect((await appeler("GET", url(m.sen26.id))).corps.lignes).toEqual(r.corps.lignes);
    // Saving again replaces the counts (no duplicate row).
    await appeler("PUT", url(m.sen26.id), { lignes: [{ equipeId: m.sen26.id, sanctions: [0, 0, 0, 0, 0, 0] }] });
    const apres = await appeler("GET", url(m.sen26.id));
    expect(apres.corps.lignes.find((l: any) => l.equipeId === m.sen26.id).total).toBe(0);
  });

  it("refuses a team of another league, and invalid counts", async () => {
    const appeler = t.appel(await referent());
    expect((await appeler("PUT", url(m.sen26.id), { lignes: [{ equipeId: m.u20.id, sanctions: [1, 0, 0, 0, 0, 0] }] })).statut).toBe(400);
    expect((await appeler("PUT", url(m.sen26.id), { lignes: [{ equipeId: m.sen26.id, sanctions: [1, 0, 0] }] })).statut).toBe(400);
    expect((await appeler("PUT", url(m.sen26.id), { lignes: [{ equipeId: m.sen26.id, sanctions: [-1, 0, 0, 0, 0, 0] }] })).statut).toBe(
      400,
    );
    expect((await appeler("PUT", url(m.sen26.id), { lignes: [{ equipeId: m.sen26.id, sanctions: [100, 0, 0, 0, 0, 0] }] })).statut).toBe(
      400,
    );
  });

  it("stays private to the club: another club's team is forbidden, and its counts are never shown", async () => {
    const ref = await referent();
    expect((await t.appel(ref)("GET", url(m.mionsSen26.id))).statut).toBe(403);
    expect((await t.appel(ref)("PUT", url(m.mionsSen26.id), { lignes: [] })).statut).toBe(403);
    const autre = await t.compte({ login: `FPM${Math.random().toString(36).slice(2, 6)}`, role: "referent", clubId: m.mions.id });
    const vu = await t.appel(autre)("GET", url(m.mionsSen26.id));
    expect(vu.statut).toBe(200);
    expect(vu.corps.lignes.every((l: any) => l.total === 0)).toBe(true); // nothing entered by OL Sud is visible
  });

  it("needs an account", async () => {
    expect((await t.appel()("GET", url(m.sen26.id))).statut).toBe(401);
  });
});
