// Planned sessions over HTTP: planning a session of library exercises, who may touch it, and what is refused.

import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("planned sessions: routes", () => {
  let t: AppTest;
  let m: Monde;
  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterAll(() => t.fermer());

  const login = () => `PS${Math.random().toString(36).slice(2, 8)}`;
  const referent = (clubId = m.ol.id) => t.compte({ login: login(), role: "referent", clubId });
  const exemple = async (appeler: ReturnType<AppTest["appel"]>) => (await appeler("GET", "/exercices")).corps.find((e: any) => e.exemple);
  const seance = (extra: Record<string, unknown> = {}) => ({
    equipeId: m.sen26.id,
    date: "2026-12-15",
    heure: "19:30",
    dureePrevueMin: 90,
    objectif: "Conserver le ballon",
    blocs: [],
    simultane: false,
    ...extra,
  });

  it("plans a session of library exercises, then reads it back by period and in order", async () => {
    const appeler = t.appel(await referent());
    const ex = await exemple(appeler);
    const cree = await appeler("POST", "/planning-seances", seance({ blocs: [{ exerciceId: ex.id }] }));
    expect(cree.statut).toBe(201);
    expect(cree.corps).toMatchObject({
      equipeId: m.sen26.id,
      date: "2026-12-15",
      heure: "19:30",
      dureePrevueMin: 90,
      objectif: "Conserver le ballon",
      simultane: false,
      blocs: [{ exerciceId: ex.id }],
    });

    await appeler("POST", "/planning-seances", seance({ date: "2026-12-17", heure: "19:00" }));
    await appeler("POST", "/planning-seances", seance({ date: "2026-12-29" })); // another week

    const semaine = await appeler("GET", `/planning-seances?equipeId=${m.sen26.id}&du=2026-12-14&au=2026-12-20`);
    expect(semaine.statut).toBe(200);
    expect(semaine.corps.map((s: any) => s.date)).toEqual(["2026-12-15", "2026-12-17"]);
    const tout = await appeler("GET", `/planning-seances?equipeId=${m.sen26.id}`);
    expect(tout.corps.map((s: any) => s.date)).toEqual(["2026-12-15", "2026-12-17", "2026-12-29"]);
  });

  it("updates only what is sent (exercises order, time, length, objective, set-up mode) and deletes", async () => {
    const appeler = t.appel(await referent());
    const [a, b] = (await appeler("GET", "/exercices")).corps.filter((e: any) => e.exemple);
    const id = (await appeler("POST", "/planning-seances", seance({ blocs: [{ exerciceId: a.id }, { exerciceId: b.id }] }))).corps.id;

    const r = await appeler("PATCH", `/planning-seances/${id}`, {
      blocs: [{ exerciceId: b.id }, { exerciceId: a.id }],
      simultane: true,
      heure: "20:00",
      dureePrevueMin: 60,
      objectif: "Autre",
    });
    expect(r.statut).toBe(200);
    expect(r.corps).toMatchObject({
      blocs: [{ exerciceId: b.id }, { exerciceId: a.id }],
      simultane: true,
      heure: "20:00",
      dureePrevueMin: 60,
      objectif: "Autre",
      date: "2026-12-15",
    });
    // A partial update leaves the rest alone.
    const seul = await appeler("PATCH", `/planning-seances/${id}`, { objectif: "" });
    expect(seul.corps).toMatchObject({ objectif: null, heure: "20:00", blocs: [{ exerciceId: b.id }, { exerciceId: a.id }] });

    expect((await appeler("DELETE", `/planning-seances/${id}`)).corps).toEqual({ ok: true, id });
    expect((await appeler("PATCH", `/planning-seances/${id}`, { objectif: "x" })).statut).toBe(404);
  });

  it("is private to the team: another club, or an educator outside the team, is refused", async () => {
    const ref = t.appel(await referent());
    const id = (await ref("POST", "/planning-seances", seance())).corps.id;

    const autreClub = t.appel(await referent(m.mions.id));
    expect((await autreClub("GET", `/planning-seances?equipeId=${m.sen26.id}`)).statut).toBe(403);
    expect((await autreClub("POST", "/planning-seances", seance())).statut).toBe(403);
    expect((await autreClub("PATCH", `/planning-seances/${id}`, { objectif: "pirate" })).statut).toBe(403);
    expect((await autreClub("DELETE", `/planning-seances/${id}`)).statut).toBe(403);

    // An educator restricted to the U20 team does not reach the senior team.
    const educU20 = t.appel(await t.compte({ login: login(), role: "user", clubId: m.ol.id, equipeIds: [m.u20.id] }));
    expect((await educU20("GET", `/planning-seances?equipeId=${m.sen26.id}`)).statut).toBe(403);
    expect((await educU20("GET", `/planning-seances?equipeId=${m.u20.id}`)).statut).toBe(200);

    expect((await t.appel()("GET", `/planning-seances?equipeId=${m.sen26.id}`)).statut).toBe(401);
  });

  it("refuses an exercise of another club, accepts one of the club and the shipped examples", async () => {
    const olRef = t.appel(await referent());
    const mionsRef = t.appel(await referent(m.mions.id));
    const prive = (
      await mionsRef("POST", "/exercices", {
        nom: "Secret de Mions",
        themes: ["pressing"],
        categories: ["Seniors"],
        dureeMin: 10,
        nbJoueurs: 10,
        rpe: 5,
        schema: [],
      })
    ).corps.id;
    const duClub = (
      await olRef("POST", "/exercices", {
        nom: "Atelier OL",
        themes: ["pressing"],
        categories: ["Seniors"],
        dureeMin: 10,
        nbJoueurs: 10,
        rpe: 5,
        schema: [],
      })
    ).corps.id;

    expect((await olRef("POST", "/planning-seances", seance({ blocs: [{ exerciceId: prive }] }))).statut).toBe(400);
    expect((await olRef("POST", "/planning-seances", seance({ blocs: [{ exerciceId: "inconnu" }] }))).statut).toBe(400);
    const ok = await olRef(
      "POST",
      "/planning-seances",
      seance({ blocs: [{ exerciceId: duClub }, { exerciceId: (await exemple(olRef)).id }] }),
    );
    expect(ok.statut).toBe(201);
    // The same check applies when the list of exercises is changed afterwards.
    expect((await olRef("PATCH", `/planning-seances/${ok.corps.id}`, { blocs: [{ exerciceId: prive }] })).statut).toBe(400);
  });

  it("validates what is sent", async () => {
    const appeler = t.appel(await referent());
    const refuse = async (extra: Record<string, unknown>) =>
      expect((await appeler("POST", "/planning-seances", seance(extra))).statut).toBe(400);
    await refuse({ date: "15/12/2026" });
    await refuse({ date: "2026-02-30" }); // looks like a date, is not one
    await refuse({ heure: "25:00" });
    await refuse({ heure: "7h30" });
    await refuse({ dureePrevueMin: 5 });
    await refuse({ dureePrevueMin: 400 });
    await refuse({ objectif: "x".repeat(201) });
    await refuse({ blocs: Array.from({ length: 21 }, () => ({ exerciceId: "x" })) });
    await refuse({ blocs: "pas une liste" });
    expect((await appeler("GET", `/planning-seances?equipeId=${m.sen26.id}&du=pas-une-date`)).statut).toBe(400);
    expect((await appeler("GET", "/planning-seances")).statut).toBe(400); // equipeId required
    expect((await appeler("POST", "/planning-seances", seance({ equipeId: "inconnue" }))).statut).toBe(404);
  });
});
