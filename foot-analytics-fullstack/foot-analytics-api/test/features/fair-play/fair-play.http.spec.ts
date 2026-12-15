// Fair-play points over HTTP: the table of a league, saving the counts by hand, and who may read or write it.

import { PointsFairPlay } from "@/features/fair-play/points-fair-play.entity";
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

  it("counts a club once when its short and full names were imported as two teams", async () => {
    const court = await t.f.club("FCLCR");
    const complet = await t.f.club("FC Lyon Croix Rousse");
    const meme = { saisonId: m.s26.id, categorie: "Seniors", division: "D2", poule: "A", competitionLibelle: "Seniors D2 / Phase Unique" };
    const eqCourt = await t.f.equipe({ clubId: court.id, nom: "Seniors D2 Poule A", ...meme });
    const eqComplet = await t.f.equipe({ clubId: complet.id, nom: "Seniors D2 Poule A", ...meme });
    const appeler = t.appel(await referent());

    const avant = await appeler("GET", url(m.sen26.id));
    const noms = avant.corps.lignes.map((l: any) => l.nom);
    expect(noms.filter((n: string) => /FCLCR|Croix Rousse/.test(n))).toEqual(["FC Lyon Croix Rousse"]); // one line, the full name
    const ligneClub = avant.corps.lignes.find((l: any) => l.nom === "FC Lyon Croix Rousse");
    expect(ligneClub.equipeId).toBe(eqComplet.id);

    // Counts typed on the short-name team are stored under the club, and the duplicate holds nothing of its own.
    const r = await appeler("PUT", url(m.sen26.id), { lignes: [{ equipeId: eqCourt.id, sanctions: [2, 0, 0, 0, 0, 0] }] });
    expect(r.statut).toBe(200);
    expect(r.corps.lignes.find((l: any) => l.nom === "FC Lyon Croix Rousse")).toMatchObject({ total: 4, sanctions: [2, 0, 0, 0, 0, 0] });
    const lignes = await t.ds.getRepository(PointsFairPlay).find({ where: { equipeSaisieId: m.sen26.id } });
    expect(lignes.filter((x) => [eqCourt.id, eqComplet.id].includes(x.equipeId)).map((x) => x.equipeId)).toEqual([eqComplet.id]);
  });

  it("adds up the counts of a club that had been entered under both names, then keeps a single row", async () => {
    const court = await t.f.club("USML");
    const complet = await t.f.club("US Meyzieu Lyon");
    const meme = { saisonId: m.s26.id, categorie: "Seniors", division: "D2", poule: "A", competitionLibelle: "Seniors D2 / Phase Unique" };
    const eqCourt = await t.f.equipe({ clubId: court.id, nom: "Seniors D2 Poule A", ...meme });
    const eqComplet = await t.f.equipe({ clubId: complet.id, nom: "Seniors D2 Poule A", ...meme });
    const ref = await referent();
    const repo = t.ds.getRepository(PointsFairPlay);
    await repo.save([
      repo.create({ clubId: m.ol.id, equipeSaisieId: m.sen26.id, equipeId: eqCourt.id, s1: 1 }),
      repo.create({ clubId: m.ol.id, equipeSaisieId: m.sen26.id, equipeId: eqComplet.id, s1: 2, s2: 1 }),
    ]);
    const lu = await t.appel(ref)("GET", url(m.sen26.id));
    expect(lu.corps.lignes.find((l: any) => l.nom === "US Meyzieu Lyon")).toMatchObject({ sanctions: [3, 1, 0, 0, 0, 0], total: 10 });
    await t.appel(ref)("PUT", url(m.sen26.id), { lignes: [{ equipeId: eqComplet.id, sanctions: [3, 1, 0, 0, 0, 0] }] });
    const restantes = await repo.find({ where: { equipeSaisieId: m.sen26.id } });
    expect(restantes.filter((x) => [eqCourt.id, eqComplet.id].includes(x.equipeId))).toHaveLength(1);
  });

  it("needs an account", async () => {
    expect((await t.appel()("GET", url(m.sen26.id))).statut).toBe(401);
  });
});
