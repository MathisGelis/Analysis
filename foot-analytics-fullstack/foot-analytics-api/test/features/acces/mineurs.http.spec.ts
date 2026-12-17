// Les joueurs de moins de 15 ans d'un autre club : prenom + initiale partout, introuvables par leur nom, absents de la recherche
// avancee. Leur propre club et l'administrateur les voient en entier.

import { strFromU8, unzipSync } from "fflate";

import { MineursService } from "@/features/acces/mineurs.service";
import { Composition } from "@/features/matchs/composition.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("joueurs de moins de 15 ans (HTTP)", () => {
  let t: AppTest;
  let m: Monde;
  let date: { id: string };
  let u13: { id: string };
  let olU13: { id: string };
  let matchU13: { id: string };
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
    olU13 = await t.f.equipe({
      clubId: m.ol.id,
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
      equipeDomId: olU13.id,
      equipeExtId: equipeU13.id,
      saisonId: m.s26.id,
      date: "2026-11-01",
      statut: "joue",
      scoreDom: 0,
      scoreExt: 2,
    } as any);
    matchU13 = match;
    await t.f.evenement({ matchId: match.id, type: "but", minute: 12, joueur: "JEUNENOMB Noa", equipe: "ext" });
    await t.f.evenement({ matchId: match.id, type: "but", minute: 40, joueur: "PETITNOMA Theo", equipe: "ext" });
    await t.f.evenement({ matchId: match.id, type: "carton", sousType: "jaune", minute: 50, joueur: "JEUNENOMB Noa", equipe: "ext" });
    await t.f.compo({ matchId: match.id, cote: "ext", numero: 9, nom: "PETITNOMA", prenom: "Theo", licence: "LICMIN01" });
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

  it("la feuille d'un match, le rapport d'avant-match et son export n'ont que prenom + initiale", async () => {
    const ref = await referent(m.ol.id);
    const a = t.appel(ref);
    const fiche = await a("GET", `/matchs/${matchU13.id}`);
    expect(fiche.statut).toBe(200);
    const texte = JSON.stringify(fiche.corps);
    expect(texte).not.toMatch(/JEUNENOMB|PETITNOMA/);
    expect(texte).toContain("Noa J.");

    const rapport = await a("GET", `/analyse/prematch?equipeId=${olU13.id}&adversaireId=${m.mions.id}`);
    expect(rapport.statut).toBe(200);
    expect(JSON.stringify(rapport.corps)).not.toMatch(/JEUNENOMB|PETITNOMA/);
    // Temoin : sans la protection (administrateur), le rapport nomme bien ces joueurs.
    const admin = await t.compte({ login: `AP${Math.random().toString(36).slice(2, 7)}`, role: "admin" });
    const brut = await t.appel(admin)("GET", `/analyse/prematch?equipeId=${olU13.id}&adversaireId=${m.mions.id}`);
    expect(JSON.stringify(brut.corps)).toMatch(/JEUNENOMB/);

    const url = `${await t.app.getUrl()}/api/analyse/prematch/export?equipeId=${olU13.id}&adversaireId=${m.mions.id}`.replace(
      "[::1]",
      "localhost",
    );
    const res = await fetch(url, { headers: { Authorization: `Bearer ${ref.jeton}` } });
    expect(res.status).toBe(200);
    const fichiers = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const xml = Object.entries(fichiers)
      .filter(([nom]) => nom.endsWith(".xml"))
      .map(([, d]) => strFromU8(d))
      .join("\n");
    expect(xml).not.toMatch(/JEUNENOMB|PETITNOMA/);
  });

  it("le club du joueur voit sa feuille de match en entier ; une equipe de jeunes n'est pas prise pour un joueur", async () => {
    const mions = t.appel(await referent(m.mions.id));
    expect(JSON.stringify((await mions("GET", `/matchs/${matchU13.id}`)).corps)).toContain("JEUNENOMB Noa");
    const poule = await t.appel(await referent(m.ol.id))("GET", `/analyse/poule?equipeId=${olU13.id}`);
    expect(poule.statut).toBe(200);
    expect(JSON.stringify(poule.corps)).not.toContain("moins15");
  });
});
