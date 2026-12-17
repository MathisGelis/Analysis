// Les joueurs de moins de 15 ans d'un autre club : prenom + initiale partout, introuvables par leur nom, absents de la recherche
// avancee. Leur propre club et l'administrateur les voient en entier.

import { MineursService } from "@/features/acces/mineurs.service";
import { Composition } from "@/features/matchs/composition.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("joueurs de moins de 15 ans (HTTP)", () => {
  let t: AppTest;
  let m: Monde;
  let date: { id: string };
  let u13: { id: string };
  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    // Un joueur de Mions ne en 2014 (date connue), et un autre sans date mais aligne cette saison en U13.
    date = await t.f.joueur({
      nom: "PETITNOMA",
      prenom: "Theo",
      clubId: m.mions.id,
      dateNaissance: "2014-03-01",
      licence: "LICMIN01",
    } as any);
    u13 = await t.f.joueur({ nom: "JEUNENOMB", prenom: "Noa", clubId: m.mions.id, licence: "LICMIN02" } as any);
    const equipeU13 = await t.f.equipe({
      clubId: m.mions.id,
      saisonId: m.s26.id,
      nom: "U13 D1",
      categorie: "U13",
      division: "D1",
      poule: "A",
      competitionLibelle: "U13 D1",
    } as any);
    const match = await t.f.match({
      clubDom: m.ol.id,
      clubExt: m.mions.id,
      equipeExtId: equipeU13.id,
      saisonId: m.s26.id,
      date: "2026-11-01",
      statut: "joue",
    } as any);
    const compos = t.ds.getRepository(Composition);
    await compos.save(
      compos.create({
        id: "compo-u13-1",
        matchId: match.id,
        cote: "ext",
        numero: 7,
        nom: "JEUNENOMB",
        prenom: "Noa",
        licence: "LICMIN02",
        titulaire: true,
      }),
    );
    t.app.get(MineursService).oublier();
  });
  afterAll(() => t.fermer());

  const referent = (clubId: string) => t.compte({ login: `RM${Math.random().toString(36).slice(2, 7)}`, role: "referent", clubId });

  it("un autre club ne voit que le prenom et l'initiale, sans licence ni date de naissance", async () => {
    const a = t.appel(await referent(m.ol.id));
    const liste = await a("GET", `/joueurs?clubId=${m.mions.id}`);
    expect(liste.statut).toBe(200);
    const texte = JSON.stringify(liste.corps);
    expect(texte).not.toContain("PETITNOMA");
    expect(texte).not.toContain("JEUNENOMB");
    expect(texte).not.toContain("LICMIN0");
    expect(liste.corps.find((j: any) => j.id === date.id)).toMatchObject({ nom: "P.", prenom: "Theo", moins15: true, dateNaissance: null });
    expect(liste.corps.find((j: any) => j.id === u13.id)).toMatchObject({ nom: "J.", prenom: "Noa", moins15: true });
    // Un adulte du meme club reste nomme (ses champs prives restent masques comme avant).
    expect(liste.corps.find((j: any) => j.id === m.joueurMions.id)).toMatchObject({ nom: "MARTIN" });

    const fiche = await a("GET", `/joueurs/${date.id}`);
    expect(JSON.stringify(fiche.corps)).not.toContain("PETITNOMA");
  });

  it("introuvable par son nom pour un autre club", async () => {
    const a = t.appel(await referent(m.ol.id));
    for (const q of ["PETITNOMA", "JEUNENOMB"]) {
      const r = await a("POST", "/joueurs/recherche", { q });
      expect(r.statut).toBe(200);
      expect(JSON.stringify(r.corps)).not.toContain(q);
      expect(r.corps).toHaveLength(0);
    }
  });

  it("son propre club et l'administrateur le voient en entier", async () => {
    const mions = await t.appel(await referent(m.mions.id))("GET", `/joueurs?clubId=${m.mions.id}`);
    expect(JSON.stringify(mions.corps)).toContain("PETITNOMA");
    expect(mions.corps.find((j: any) => j.id === date.id).moins15).toBeUndefined();
    const admin = await t.appel(await t.compte({ login: `AM${Math.random().toString(36).slice(2, 7)}`, role: "admin" }))(
      "GET",
      `/joueurs?clubId=${m.mions.id}`,
    );
    expect(JSON.stringify(admin.corps)).toContain("JEUNENOMB");
  });
});
