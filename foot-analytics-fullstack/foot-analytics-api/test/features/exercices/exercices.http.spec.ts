// Exercise library over HTTP: shipped examples, club sharing, who may edit, validation of what is sent.

import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("exercise library: routes", () => {
  let t: AppTest;
  let m: Monde;
  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterAll(() => t.fermer());

  const login = () => `EX${Math.random().toString(36).slice(2, 8)}`;
  const referent = (clubId = m.ol.id) => t.compte({ login: login(), role: "referent", clubId });
  const educateur = (clubId = m.ol.id) => t.compte({ login: login(), role: "user", clubId });

  const exercice = (extra: Record<string, unknown> = {}) => ({
    nom: "Jeu réduit 4 contre 4",
    themes: ["jeux-reduits", "possession"],
    categories: ["Seniors"],
    dureeMin: 15,
    nbJoueurs: 10,
    rpe: 6,
    terrain: "30 × 20 m",
    objectif: "Conserver le ballon.",
    schema: [
      { t: "joueur", x: 100, y: 100, couleur: "bleu" },
      { t: "plot", x: 50, y: 50 },
      { t: "but", x: 200, y: 24, angle: 90 },
    ],
    materielManuel: ["Chronomètre"],
    ...extra,
  });

  it("serves the reference lists (categories, theme families, pitches) to any signed-in account", async () => {
    const r = await t.appel(await educateur())("GET", "/exercices/referentiel");
    expect(r.statut).toBe(200);
    expect(r.corps.categories).toContain("U12-U13");
    expect(r.corps.familles.length).toBeGreaterThanOrEqual(8);
    expect(r.corps.familles.flatMap((f: any) => f.sousThemes.map((s: any) => s.id))).toContain("corner-def");
    expect(r.corps.terrains).toContain("Demi-terrain");
  });

  it("requires a signed-in account", async () => {
    expect((await t.appel()("GET", "/exercices")).statut).toBe(401);
    expect((await t.appel()("POST", "/exercices", exercice())).statut).toBe(401);
  });

  it("lists about twenty shipped examples, read-only, with their diagram", async () => {
    const r = await t.appel(await educateur())("GET", "/exercices");
    expect(r.statut).toBe(200);
    const exemples = r.corps.filter((e: any) => e.exemple);
    expect(exemples.length).toBeGreaterThanOrEqual(20);
    expect(exemples.every((e: any) => e.clubId === null && e.modifiable === false && e.schema.length > 0)).toBe(true);
    // Every example is complete and uses only known themes and categories.
    const ref = (await t.appel(await educateur())("GET", "/exercices/referentiel")).corps;
    const themes = new Set(ref.familles.flatMap((f: any) => f.sousThemes.map((s: any) => s.id)));
    for (const e of exemples) {
      expect(e.themes.length).toBeGreaterThan(0);
      expect(e.themes.every((x: string) => themes.has(x))).toBe(true);
      expect(e.categories.every((c: string) => ref.categories.includes(c))).toBe(true);
      expect(e.objectif && e.consignes).toBeTruthy();
    }
  });

  it("an educator creates an exercise for the club, which every coach of the club sees and no other club does", async () => {
    const auteur = await educateur();
    const cree = await t.appel(auteur)("POST", "/exercices", exercice({ nom: "Atelier privé du club OL" }));
    expect(cree.statut).toBe(201);
    expect(cree.corps).toMatchObject({
      clubId: m.ol.id,
      exemple: false,
      modifiable: true,
      themes: ["jeux-reduits", "possession"],
      materielManuel: ["Chronomètre"],
    });
    expect(cree.corps.auteurNom).toMatch(/\.$/); // "Prenom N."

    const collegue = await educateur();
    const vu = await t.appel(collegue)("GET", "/exercices");
    const sien = vu.corps.find((e: any) => e.id === cree.corps.id);
    expect(sien).toMatchObject({ nom: "Atelier privé du club OL", modifiable: false }); // visible, not editable by another educator

    const autreClub = await educateur(m.mions.id);
    expect((await t.appel(autreClub)("GET", "/exercices")).corps.some((e: any) => e.id === cree.corps.id)).toBe(false);
    expect((await t.appel(autreClub)("GET", `/exercices/${cree.corps.id}`)).statut).toBe(404);
    expect((await t.appel(autreClub)("PATCH", `/exercices/${cree.corps.id}`, exercice())).statut).toBe(404);
    expect((await t.appel(autreClub)("DELETE", `/exercices/${cree.corps.id}`)).statut).toBe(404);
    expect((await t.appel(autreClub)("POST", `/exercices/${cree.corps.id}/dupliquer`)).statut).toBe(404);
  });

  it("only the author edits or deletes a club exercise, not even a club referent", async () => {
    const auteur = await educateur();
    const id = (await t.appel(auteur)("POST", "/exercices", exercice({ nom: "À modifier" }))).corps.id;

    const collegue = await educateur();
    expect((await t.appel(collegue)("PATCH", `/exercices/${id}`, exercice({ nom: "Piraté" }))).statut).toBe(403);
    expect((await t.appel(collegue)("DELETE", `/exercices/${id}`)).statut).toBe(403);

    const ok = await t.appel(auteur)(
      "PATCH",
      `/exercices/${id}`,
      exercice({ nom: "Modifié par l'auteur", rpe: 8, themes: ["pressing"], terrain: "25 × 18 m, couloir" }),
    );
    expect(ok.statut).toBe(200);
    expect(ok.corps).toMatchObject({ nom: "Modifié par l'auteur", rpe: 8, themes: ["pressing"], terrain: "25 × 18 m, couloir" });

    const ref = await referent();
    expect((await t.appel(ref)("PATCH", `/exercices/${id}`, exercice({ nom: "Revu par le référent" }))).statut).toBe(403);
    expect((await t.appel(ref)("DELETE", `/exercices/${id}`)).statut).toBe(403);
    // A referent of ANOTHER club does not reach it.
    expect((await t.appel(await referent(m.mions.id))("PATCH", `/exercices/${id}`, exercice())).statut).toBe(404);

    expect((await t.appel(auteur)("DELETE", `/exercices/${id}`)).corps).toEqual({ ok: true, id });
    expect((await t.appel(auteur)("GET", `/exercices/${id}`)).statut).toBe(404);
  });

  it("never edits or deletes a shipped example, but duplicates it into the club to edit the copy", async () => {
    const ref = await referent();
    const appeler = t.appel(ref);
    const exemple = (await appeler("GET", "/exercices")).corps.find((e: any) => e.exemple);
    expect((await appeler("PATCH", `/exercices/${exemple.id}`, exercice())).statut).toBe(403);
    expect((await appeler("DELETE", `/exercices/${exemple.id}`)).statut).toBe(403);

    const copie = await appeler("POST", `/exercices/${exemple.id}/dupliquer`);
    expect(copie.statut).toBe(201);
    expect(copie.corps).toMatchObject({
      clubId: m.ol.id,
      exemple: false,
      modifiable: true,
      themes: exemple.themes,
      schema: exemple.schema,
    });
    expect(copie.corps.nom).toBe(`${exemple.nom} (copie)`);
    expect(copie.corps.id).not.toBe(exemple.id);
    expect((await appeler("PATCH", `/exercices/${copie.corps.id}`, exercice({ nom: "Ma version" }))).statut).toBe(200);
    // The example itself is untouched.
    expect((await appeler("GET", `/exercices/${exemple.id}`)).corps.nom).toBe(exemple.nom);
  });

  it("a coach duplicates an exercise of a colleague and becomes the author of the copy", async () => {
    const auteur = await educateur();
    const id = (await t.appel(auteur)("POST", "/exercices", exercice())).corps.id;
    const collegue = await educateur();
    const copie = await t.appel(collegue)("POST", `/exercices/${id}/dupliquer`);
    expect(copie.statut).toBe(201);
    expect(copie.corps).toMatchObject({ auteurId: collegue.user.id, modifiable: true });
  });

  it("an administrator has to name the club; a club account cannot create for another club", async () => {
    const admin = await t.compte({ login: login(), role: "admin" });
    expect((await t.appel(admin)("POST", "/exercices", exercice())).statut).toBe(400);
    expect((await t.appel(admin)("POST", "/exercices", exercice({ clubId: "inconnu" }))).statut).toBe(400);
    const ok = await t.appel(admin)("POST", "/exercices", exercice({ clubId: m.mions.id }));
    expect(ok.statut).toBe(201);
    expect(ok.corps.clubId).toBe(m.mions.id);

    // clubId sent by a club account is ignored: the exercise goes to its own club.
    const r = await t.appel(await educateur())("POST", "/exercices", exercice({ clubId: m.mions.id }));
    expect(r.statut).toBe(201);
    expect(r.corps.clubId).toBe(m.ol.id);
  });

  it("validates what is sent", async () => {
    const appeler = t.appel(await educateur());
    const refuse = async (extra: Record<string, unknown>) =>
      expect((await appeler("POST", "/exercices", exercice(extra))).statut).toBe(400);
    await refuse({ nom: undefined });
    await refuse({ nom: "   " });
    await refuse({ themes: [] });
    await refuse({ themes: ["inconnu"] });
    await refuse({ categories: [] });
    await refuse({ categories: ["U99"] });
    await refuse({ rpe: 11 });
    await refuse({ rpe: 0 });
    await refuse({ dureeMin: 0 });
    await refuse({ dureeMin: 500 });
    await refuse({ nbJoueurs: 100 });
    await refuse({ terrain: "x".repeat(41) });
    await refuse({ objectif: "x".repeat(2001) });
    await refuse({ schema: [{ t: "tank", x: 1, y: 1 }] });
    await refuse({ schema: [{ t: "plot", x: 999, y: 1 }] });
    await refuse({ schema: "pas une liste" });
    await refuse({ materielManuel: Array.from({ length: 21 }, (_, i) => `m${i}`) });
  });

  it("stores the diagram normalised and de-duplicates themes and equipment", async () => {
    const r = await t.appel(await educateur())(
      "POST",
      "/exercices",
      exercice({
        themes: ["pressing", "pressing", "bloc"],
        materielManuel: ["Sifflet", " Sifflet ", ""],
        schema: [{ t: "plot", x: 10.4, y: 20.6, cache: "x" }],
      }),
    );
    expect(r.statut).toBe(201);
    expect(r.corps.themes).toEqual(["pressing", "bloc"]);
    expect(r.corps.materielManuel).toEqual(["Sifflet"]);
    expect(r.corps.schema).toEqual([{ t: "plot", x: 10, y: 21 }]);
  });

  it("answers 404 for an unknown exercise", async () => {
    const appeler = t.appel(await educateur());
    expect((await appeler("GET", "/exercices/inconnu")).statut).toBe(404);
    expect((await appeler("POST", "/exercices/inconnu/dupliquer")).statut).toBe(404);
  });
});
