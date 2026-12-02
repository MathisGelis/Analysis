// POST /joueurs/equipe/:id/create (issue 38) : la creation ne doit jamais ecraser un joueur existant, et le corps
// est valide strictement (champ inconnu, dont `id`, = 400).

import { Joueur } from "@/features/joueurs/joueur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("POST /joueurs/equipe/:id/create", () => {
  let t: AppTest;
  let m: Monde;
  let educOl: { jeton: string };
  let admin: { jeton: string };

  const chemin = () => `/joueurs/equipe/${m.sen26.id}/create`;
  const lire = (id: string) => t.ds.getRepository(Joueur).findOneByOrFail({ id });
  const nbJoueurs = () => t.ds.getRepository(Joueur).count();

  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    const repo = t.ds.getRepository(Joueur);
    await repo.update(m.joueurOl.id, { matchs: 12, minutes: 900, buts: 5 });
    await repo.update(m.joueurMions.id, { matchs: 20, minutes: 1500, buts: 9 });
    educOl = await t.compte({ login: "EDUCCREATE", role: "user", clubId: m.ol.id, equipeIds: [m.sen26.id] });
    admin = await t.compte({ login: "ADMCREATE", role: "admin" });
  });
  afterAll(() => t.fermer());

  it("un id de joueur existant du MEME club est refuse (400) et le joueur reste intact", async () => {
    const avant = await lire(m.joueurOl.id);
    const r = await t.appel(educOl)("POST", chemin(), { id: m.joueurOl.id, nom: "ECRASE", buts: 99, matchs: 0 });
    expect(r.statut).toBe(400);
    expect(await lire(m.joueurOl.id)).toEqual(avant);
  });

  it("un id de joueur d'un AUTRE club est refuse (400) et ce joueur reste intact (clubId, stats)", async () => {
    const avant = await lire(m.joueurMions.id);
    const r = await t.appel(educOl)("POST", chemin(), { id: m.joueurMions.id, nom: "VOLE", clubId: m.ol.id, buts: 0 });
    expect(r.statut).toBe(400);
    const apres = await lire(m.joueurMions.id);
    expect(apres).toEqual(avant);
    expect(apres.clubId).toBe(m.mions.id);
    expect(apres.buts).toBe(9);
  });

  it("l'id d'un joueur existant est refuse aussi pour un admin", async () => {
    const avant = await lire(m.joueurMions.id);
    const r = await t.appel(admin)("POST", chemin(), { id: m.joueurMions.id, nom: "ADMIN" });
    expect(r.statut).toBe(400);
    expect(await lire(m.joueurMions.id)).toEqual(avant);
  });

  it.each([
    ["champ inconnu", { nom: "X", inconnu: 1 }],
    ["createdAt", { nom: "X", createdAt: "2020-01-01" }],
    ["champ interne", { nom: "X", scoreFatigue: 10 }],
    ["id inexistant", { nom: "X", id: "00000000-0000-4000-8000-000000000000" }],
  ])("%s : 400 et aucun joueur cree", async (_n, corps) => {
    const avant = await nbJoueurs();
    const r = await t.appel(educOl)("POST", chemin(), corps);
    expect(r.statut).toBe(400);
    expect(await nbJoueurs()).toBe(avant);
  });

  it("corps valide : 201, id genere par le serveur, clubId = club de l'equipe", async () => {
    const r = await t.appel(educOl)("POST", chemin(), { nom: "NOUVEAU", prenom: "Test", poste: "Milieu", buts: 0 });
    expect(r.statut).toBe(201);
    expect(r.corps.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    expect([m.joueurOl.id, m.joueurMions.id]).not.toContain(r.corps.id);
    const cree = await lire(r.corps.id);
    expect(cree.nom).toBe("NOUVEAU");
    expect(cree.clubId).toBe(m.ol.id);
  });

  it("deux creations identiques donnent deux ids distincts", async () => {
    const a = await t.appel(educOl)("POST", chemin(), { nom: "DOUBLON" });
    const b = await t.appel(educOl)("POST", chemin(), { nom: "DOUBLON" });
    expect([a.statut, b.statut]).toEqual([201, 201]);
    expect(a.corps.id).not.toBe(b.corps.id);
  });

  it("un non-admin qui envoie le clubId d'un autre club ne place pas le joueur ailleurs", async () => {
    const r = await t.appel(educOl)("POST", chemin(), { nom: "AILLEURS", clubId: m.mions.id });
    if (r.statut === 201) {
      expect((await lire(r.corps.id)).clubId).toBe(m.ol.id);
    } else {
      expect(r.statut).toBe(400);
    }
    const chezMions = await t.ds.getRepository(Joueur).findBy({ nom: "AILLEURS", clubId: m.mions.id });
    expect(chezMions).toHaveLength(0);
  });

  it("nom manquant : 400", async () => {
    const r = await t.appel(educOl)("POST", chemin(), { prenom: "SansNom" });
    expect(r.statut).toBe(400);
  });

  it("corps vide : 400", async () => {
    const r = await t.appel(educOl)("POST", chemin(), {});
    expect(r.statut).toBe(400);
  });

  it.each([
    ["statutMutation hors enum", { nom: "X", statutMutation: "Inconnu" }],
    ["nom non texte", { nom: 123 }],
    ["buts non numerique", { nom: "X", buts: "beaucoup" }],
    ["numeroFavori hors bornes", { nom: "X", numeroFavori: 100 }],
    ["piedFort hors enum", { nom: "X", piedFort: "tete" }],
    ["tailleCm hors bornes", { nom: "X", tailleCm: 10 }],
  ])("%s : 400", async (_n, corps) => {
    const r = await t.appel(educOl)("POST", chemin(), corps);
    expect(r.statut).toBe(400);
  });

  it("sans jeton : 401", async () => {
    const r = await t.appel()("POST", chemin(), { nom: "ANON" });
    expect(r.statut).toBe(401);
  });
});
