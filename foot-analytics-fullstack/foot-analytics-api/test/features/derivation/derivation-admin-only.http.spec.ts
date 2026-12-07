// Les routes de reconstruction recalculent toute la base : reservees aux administrateurs (#43).

import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

const ROUTES = ["/derivation/rebuild", "/derivation/rebuild/tache", "/derivation/joueurs", "/derivation/classement"];

describe("derivation : routes de reconstruction reservees aux administrateurs", () => {
  let t: AppTest;
  let m: Monde;
  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterAll(() => t.fermer());

  it.each(ROUTES)("POST %s sans jeton : 401", async (route) => {
    expect((await t.appel()("POST", route)).statut).toBe(401);
  });

  it.each(ROUTES)("POST %s avec un compte non administrateur (referent) : 403", async (route) => {
    const referent = await t.compte({ login: `RF${ROUTES.indexOf(route)}`, role: "referent", clubId: m.ol.id });
    expect((await t.appel(referent)("POST", route)).statut).toBe(403);
  });

  it.each(ROUTES)("POST %s avec un educateur (role user) : 403", async (route) => {
    const educ = await t.compte({ login: `ED${ROUTES.indexOf(route)}`, role: "user", clubId: m.ol.id });
    expect((await t.appel(educ)("POST", route)).statut).toBe(403);
  });

  it("POST /derivation/rebuild/tache avec un administrateur : 202 et un identifiant", async () => {
    const admin = await t.compte({ login: "ADMTACHE", role: "admin" });
    const appeler = t.appel(admin);
    const lance = await appeler("POST", "/derivation/rebuild/tache");
    expect(lance.statut).toBe(202);
    expect(lance.corps).toMatchObject({ id: expect.any(String) });
    // On laisse la tache finir pour ne pas la couper a la fermeture de l'app.
    for (let i = 0; i < 100; i++) {
      const etat = (await appeler("GET", `/derivation/rebuild/tache/${lance.corps.id}`)).corps;
      if (etat.statut !== "en_cours") break;
      await new Promise((r) => setTimeout(r, 50));
    }
  });

  it("les routes maintenance/* gardent leur garde propre : 401 sans jeton, refus pour un non-admin", async () => {
    const referent = await t.compte({ login: "RFMAINT", role: "referent", clubId: m.ol.id });
    for (const route of ["/derivation/maintenance/cartons-verts", "/derivation/maintenance/formations-inventees"]) {
      expect((await t.appel()("POST", route)).statut).toBe(401);
      expect([401, 403]).toContain((await t.appel(referent)("POST", route)).statut);
    }
  });
});
