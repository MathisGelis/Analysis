// Cross-club attach through the route: administrators keep the transfer power, other accounts get 403.

import { Joueur } from "@/features/joueurs/joueur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("API : rattachement entre clubs", () => {
  let t: AppTest;
  let m: Monde;

  beforeEach(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterEach(() => t.fermer());

  const equipesDe = async (id: string) => (await t.ds.getRepository(Joueur).findOneByOrFail({ id })).equipesAttachees ?? [];

  it("an administrator can attach a player of another club to a team", async () => {
    const admin = await t.compte({ login: "AADMIN2", role: "admin", clubId: m.ol.id });
    expect((await t.appel(admin)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${m.joueurMions.id}`)).statut).toBe(201);
    expect(await equipesDe(m.joueurMions.id)).toContain(m.sen26.id);
  });

  it("a non-administrator gets 403 for a player of another club and nothing is written", async () => {
    const educ = await t.compte({ login: "EEDUC2", role: "user", clubId: m.ol.id, equipeIds: [m.sen26.id] });
    expect((await t.appel(educ)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${m.joueurMions.id}`)).statut).toBe(403);
    expect(await equipesDe(m.joueurMions.id)).toEqual([]);
  });
});
