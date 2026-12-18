// Les blessures sont des donnees de sante (mineurs compris) : un compte non administrateur ne les voit que pour les joueurs
// rattaches (joueur.equipesAttachees) a une equipe qu'il gere. Test face a l'API REELLE (jetons signes, gardes globaux).

import { Blessure } from "@/features/blessures/blessure.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("API : blessures limitees aux equipes gerees", () => {
  let t: AppTest;
  let m: Monde;

  beforeEach(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterEach(() => t.fermer());

  const ids = (r: { corps: any }) => (r.corps as { id: string }[]).map((x) => x.id).sort();
  const horsPortee = (statut: number) => expect(statut).toBe(404); // on ne revele pas l'existence

  /** Equipe A (Seniors, geree) et equipe B (U20, non geree) du meme club, un joueur et une blessure dans chacune. */
  async function scene() {
    const joueurA = await t.f.joueur({ nom: "GENERE-A", prenom: "Alex", clubId: m.ol.id, equipesAttachees: [m.sen26.id] } as any);
    const joueurB = await t.f.joueur({ nom: "GENERE-B", prenom: "Bob", clubId: m.ol.id, equipesAttachees: [m.u20.id] } as any);
    const repo = t.ds.getRepository(Blessure);
    const nouvelle = (joueurId: string, localisation: string) =>
      repo.save(repo.create({ joueurId, clubId: m.ol.id, localisation, dateDebut: "2026-10-01", statut: "Indisponible" }));
    const blessureA = await nouvelle(joueurA.id, "Mollet");
    const blessureB = await nouvelle(joueurB.id, "Hanche");
    const educA = await t.compte({ login: "EEDUCA", role: "user", clubId: m.ol.id, equipeIds: [m.sen26.id] });
    const admin = await t.compte({ login: "AADMIN", role: "admin" });
    const adminClub = await t.compte({ login: "CADMIN", role: "admin", clubId: m.ol.id });
    return { joueurA, joueurB, blessureA, blessureB, educA, admin, adminClub };
  }
  const corpsNeuf = (joueurId: string) => ({
    joueurId,
    localisation: "Dos",
    dateDebut: "2026-10-10",
    statut: "Indisponible",
    forcer: true,
  });

  it("un educateur de l'equipe A ne liste que les blessures des joueurs de l'equipe A", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("GET", "/blessures");
    expect(r.statut).toBe(200);
    expect(ids(r)).toContain(s.blessureA.id);
    expect(ids(r)).not.toContain(s.blessureB.id);
    expect(ids(r)).not.toContain(m.blessureMions.id);
  });

  it("la zone, les dates et le statut sont vus par tout compte qui gere l'equipe du joueur ; aucune gravite n'existe", async () => {
    const s = await scene();
    await t.ds.getRepository(Blessure).update(s.blessureA.id, { retourEstime: "2026-11-15" });
    const referent = await t.compte({ login: "RREFA", role: "referent", clubId: m.ol.id });
    for (const [compte, voitLeDetail] of [
      [s.educA, true],
      [referent, true],
      [s.adminClub, true],
    ] as const) {
      const liste = (await t.appel(compte)("GET", "/blessures")).corps.find((b: any) => b.id === s.blessureA.id);
      const une = (await t.appel(compte)("GET", `/blessures/${s.blessureA.id}`)).corps;
      for (const b of [liste, une]) {
        expect(b).toMatchObject({ statut: "Indisponible", dateDebut: "2026-10-01", retourEstime: "2026-11-15" }); // disponibilite : pour tous
        expect(b.localisation).toBe(voitLeDetail ? "Mollet" : null);
        expect(b).not.toHaveProperty("gravite");
      }
    }
    // Un educateur de l'equipe enregistre une zone et la relit ; une gravite envoyee est ecartee et jamais stockee ni rendue.
    const cree = await t.appel(s.educA)("POST", "/blessures", {
      ...corpsNeuf(s.joueurA.id),
      localisation: "Genou gauche",
      gravite: "Grave",
      dateDebut: "2026-12-01",
      retourEstime: "2026-12-05",
    });
    expect(cree.statut).toBe(201);
    expect(cree.corps).toMatchObject({
      localisation: "Genou gauche",
      statut: "Indisponible",
      dateDebut: "2026-12-01",
      retourEstime: "2026-12-05",
    });
    expect(cree.corps).not.toHaveProperty("gravite");
    expect((await t.ds.getRepository(Blessure).findOneBy({ id: cree.corps.id }))?.localisation).toBe("Genou gauche");
  });

  it("lecture de la blessure d'un joueur de l'equipe B : refusee, sans fuite de donnee", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("GET", `/blessures/${s.blessureB.id}`);
    horsPortee(r.statut);
    expect(JSON.stringify(r.corps)).not.toContain("Hanche");
    expect((await t.appel(s.educA)("GET", `/blessures/${s.blessureA.id}`)).statut).toBe(200);
  });

  it("modification de la blessure d'un joueur de l'equipe B : refusee et rien ne change", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("PATCH", `/blessures/${s.blessureB.id}`, {
      ...corpsNeuf(s.joueurB.id),
      localisation: "Cheville gauche",
    });
    horsPortee(r.statut);
    expect((await t.ds.getRepository(Blessure).findOneByOrFail({ id: s.blessureB.id })).localisation).toBe("Hanche");
  });

  it("suppression de la blessure d'un joueur de l'equipe B : refusee et la blessure subsiste", async () => {
    const s = await scene();
    horsPortee((await t.appel(s.educA)("DELETE", `/blessures/${s.blessureB.id}`)).statut);
    expect(await t.ds.getRepository(Blessure).findOneBy({ id: s.blessureB.id })).not.toBeNull();
  });

  it("creation d'une blessure pour un joueur de l'equipe B : refusee et rien n'est cree ; equipe A : acceptee", async () => {
    const s = await scene();
    const repo = t.ds.getRepository(Blessure);
    const avant = await repo.countBy({ joueurId: s.joueurB.id });
    horsPortee((await t.appel(s.educA)("POST", "/blessures", corpsNeuf(s.joueurB.id))).statut);
    expect(await repo.countBy({ joueurId: s.joueurB.id })).toBe(avant);
    expect((await t.appel(s.educA)("POST", "/blessures", corpsNeuf(s.joueurA.id))).statut).toBe(201);
  });

  it("modifier une blessure de l'equipe A pour la rattacher a un joueur de l'equipe B est refuse", async () => {
    const s = await scene();
    horsPortee((await t.appel(s.educA)("PATCH", `/blessures/${s.blessureA.id}`, corpsNeuf(s.joueurB.id))).statut);
    expect((await t.ds.getRepository(Blessure).findOneByOrFail({ id: s.blessureA.id })).joueurId).toBe(s.joueurA.id);
  });

  it("GET /blessures?joueurId=<joueur de l'equipe B> ne renvoie rien ou est refuse", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("GET", `/blessures?joueurId=${s.joueurB.id}`);
    if (r.statut === 200) expect(r.corps).toEqual([]);
    else horsPortee(r.statut);
    expect(JSON.stringify(r.corps)).not.toContain("Hanche");
    expect(ids(await t.appel(s.educA)("GET", `/blessures?joueurId=${s.joueurA.id}`))).toEqual([s.blessureA.id]);
  });

  it("un joueur rattache a aucune equipe : sa blessure est invisible pour un educateur limite a une equipe", async () => {
    const s = await scene();
    const libre = await t.f.joueur({ nom: "GENERE-C", prenom: "Chris", clubId: m.ol.id } as any);
    const repo = t.ds.getRepository(Blessure);
    const b = await repo.save(
      repo.create({ joueurId: libre.id, clubId: m.ol.id, localisation: "Pied", dateDebut: "2026-10-02", statut: "Indisponible" }),
    );
    expect(ids(await t.appel(s.educA)("GET", "/blessures"))).not.toContain(b.id);
    horsPortee((await t.appel(s.educA)("GET", `/blessures/${b.id}`)).statut);
  });

  it("un educateur sans equipe attribuee gere toutes les equipes du club : il voit les blessures des equipes A et B", async () => {
    const s = await scene();
    const libre = await t.compte({ login: "LLIBRE2", role: "user", clubId: m.ol.id });
    const liste = ids(await t.appel(libre)("GET", "/blessures"));
    expect(liste).toEqual(expect.arrayContaining([s.blessureA.id, s.blessureB.id]));
    expect(liste).not.toContain(m.blessureMions.id);
    expect((await t.appel(libre)("GET", `/blessures/${s.blessureB.id}`)).statut).toBe(200);
    expect((await t.appel(libre)("POST", "/blessures", corpsNeuf(s.joueurB.id))).statut).toBe(201);
  });

  it("l'administrateur voit et modifie toutes les blessures, equipes A et B", async () => {
    const s = await scene();
    for (const admin of [s.admin, s.adminClub]) {
      const liste = ids(await t.appel(admin)("GET", "/blessures"));
      expect(liste).toEqual(expect.arrayContaining([s.blessureA.id, s.blessureB.id]));
      expect((await t.appel(admin)("GET", `/blessures/${s.blessureB.id}`)).statut).toBe(200);
      expect((await t.appel(admin)("GET", `/blessures?joueurId=${s.joueurB.id}`)).corps).toHaveLength(1);
    }
    const maj = await t.appel(s.adminClub)("PATCH", `/blessures/${s.blessureB.id}`, {
      ...corpsNeuf(s.joueurB.id),
      localisation: "Hanche gauche",
    });
    expect(maj.statut).toBe(200);
    expect((await t.appel(s.adminClub)("POST", "/blessures", corpsNeuf(s.joueurB.id))).statut).toBe(201);
    expect((await t.appel(s.adminClub)("DELETE", `/blessures/${s.blessureA.id}`)).statut).toBe(200);
  });

  it("un compte sans equipe geree ne voit aucune blessure", async () => {
    const s = await scene();
    const bron = await t.f.club("Bron");
    const joueur = await t.f.joueur({ nom: "GENERE-D", prenom: "Dan", clubId: bron.id } as any);
    const repo = t.ds.getRepository(Blessure);
    const b = await repo.save(
      repo.create({ joueurId: joueur.id, clubId: bron.id, localisation: "Genou", dateDebut: "2026-10-03", statut: "Indisponible" }),
    );
    const sansEquipe = await t.compte({ login: "SSANS", role: "user", clubId: bron.id });
    const r = await t.appel(sansEquipe)("GET", "/blessures");
    expect(r.statut).toBe(200);
    expect(r.corps).toEqual([]);
    horsPortee((await t.appel(sansEquipe)("GET", `/blessures/${b.id}`)).statut);
    horsPortee((await t.appel(sansEquipe)("POST", "/blessures", corpsNeuf(joueur.id))).statut);
    // Et il ne voit pas non plus celles du club voisin.
    expect(ids(r)).not.toContain(s.blessureA.id);
  });

  it("les donnees d'un autre club restent invisibles pour un educateur de l'equipe A", async () => {
    const s = await scene();
    horsPortee((await t.appel(s.educA)("GET", `/blessures/${m.blessureMions.id}`)).statut);
    horsPortee((await t.appel(s.educA)("PATCH", `/blessures/${m.blessureMions.id}`, { ...corpsNeuf(m.joueurMions.id) })).statut);
    horsPortee((await t.appel(s.educA)("DELETE", `/blessures/${m.blessureMions.id}`)).statut);
    expect((await t.appel(s.educA)("GET", `/blessures?joueurId=${m.joueurMions.id}`)).corps).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: m.blessureMions.id })]),
    );
  });

  it("sans jeton : 401", async () => {
    expect((await t.appel()("GET", "/blessures")).statut).toBe(401);
  });
});
