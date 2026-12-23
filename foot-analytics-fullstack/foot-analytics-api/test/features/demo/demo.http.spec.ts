// Le club de demonstration dans l'application entiere : base en memoire, connexion, import de la feuille, roles, remise a zero.

import { INestApplication, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DataSource } from "typeorm";

const MOT_DE_PASSE = "Demo-Essai-2026";
const AVANT = { ...process.env };

describe("club de demonstration", () => {
  let app: INestApplication;
  let base: string;
  let jeton: string;

  const appeler = async (methode: string, chemin: string, corps?: unknown, j: string | null = jeton) => {
    const r = await fetch(`${base}${chemin}`, {
      method: methode,
      headers: { "Content-Type": "application/json", ...(j ? { Authorization: `Bearer ${j}` } : {}) },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
    const texte = await r.text();
    return { statut: r.status, corps: texte.startsWith("%PDF") ? texte : texte ? JSON.parse(texte) : null };
  };
  const demarrer = async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AppModule } = require("@/app.module");
    const a = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    a.setGlobalPrefix("api");
    a.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await a.listen(0);
    return a as INestApplication;
  };

  beforeAll(async () => {
    Object.assign(process.env, {
      MODE_DEMO: "true",
      DEMO_MOT_DE_PASSE: MOT_DE_PASSE,
      DB_TYPE: "",
      DATABASE_URL: "",
      IA_AUTO: "false",
    });
    app = await demarrer();
    base = `${(await app.getUrl()).replace("[::1]", "localhost")}/api`;
    jeton = (await appeler("POST", "/auth/login", { login: "CLAURENT", password: MOT_DE_PASSE }, null)).corps.token;
  }, 120_000);
  afterAll(async () => {
    await app?.close();
    for (const k of Object.keys(process.env)) if (!(k in AVANT)) delete process.env[k];
    Object.assign(process.env, AVANT);
  });

  const valdoise = async () => {
    const equipe = (await appeler("GET", "/equipes?clubId=demo-val")).corps.find((e: any) => /D2/.test(e.nom));
    return (await appeler("GET", "/classement")).corps.find((l: any) => l.equipeId === equipe.id);
  };

  it("travaille en memoire, sans fichier ni serveur", () => {
    const o = app.get(DataSource).options as any;
    expect(o).toMatchObject({ type: "sqljs", autoSave: false });
    expect(o.location).toBeUndefined();
  });

  it("raconte la saison : 21 points, un match dont la feuille manque, trois equipes, un suivi medical", async () => {
    expect(await valdoise()).toMatchObject({ pts: 21, joues: 10 });
    expect((await appeler("GET", "/demo")).corps).toEqual({
      feuilleImportee: false,
      prochainMatchId: "demo-prochain-match",
      adversaireId: "demo-esl",
    });
    expect((await appeler("GET", "/equipes?clubId=demo-val")).corps).toHaveLength(3);
    const blessures = (await appeler("GET", "/blessures")).corps;
    expect(blessures).toHaveLength(3);
    expect(
      blessures
        .filter((b: any) => !b.retourEstime)
        .map((b: any) => b.statut)
        .sort(),
    ).toEqual(["Indisponible", "Reprise"]);
    const direct = (await appeler("GET", "/direct/matchs/demo-prochain-match")).corps;
    expect(direct).toMatchObject({ nousCote: "dom", avantMatch: { pret: true } });
  });

  it("la feuille est un PDF, et son import donne trois points de plus sans doubler le match", async () => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { FmiService } = require("@/features/fmi/fmi.service");
    const { DemoService } = require("@/features/demo/demo.service");
    /* eslint-enable @typescript-eslint/no-require-imports */
    const avant = (await appeler("GET", "/matchs?clubId=demo-val")).corps.length;
    expect((await appeler("GET", "/demo/feuille")).corps).toMatch(/^%PDF-1\.4/);
    // Le lecteur de PDF a son propre test (feuilles-demo.spec) : on importe ici ce qu'il en lit.
    jest.spyOn(app.get(FmiService) as any, "parseBuffer").mockResolvedValue((app.get(DemoService) as any).saison.aImporter);
    const fd = new FormData();
    fd.append("file", new Blob(["%PDF-1.4\n"], { type: "application/pdf" }), "f.pdf");
    const r = await fetch(`${base}/fmi/import`, { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: fd });
    expect(r.status).toBe(201);
    expect(await valdoise()).toMatchObject({ pts: 24, joues: 11, rang: 2 });
    expect((await appeler("GET", "/matchs?clubId=demo-val")).corps).toHaveLength(avant);
    expect((await appeler("GET", "/demo")).corps.feuilleImportee).toBe(true);
  });

  it("refuse une feuille de vrais clubs : ses joueurs seraient visibles de tous", async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { FmiService } = require("@/features/fmi/fmi.service");
    const vraie = { equipe_recevante: "Club A 1", equipe_visiteuse: "Club B 1", score_recevant: 1, score_visiteur: 0, numero_match: "5" };
    for (const numeros of [
      { club_recevant_id: "500001", club_visiteur_id: "500002" },
      { club_recevant_id: "999001", club_visiteur_id: "500002" },
      {},
    ])
      await expect(app.get(FmiService).importParsed({ ...vraie, ...numeros })).rejects.toThrow("feuilles fictives");
    expect((await appeler("GET", "/clubs")).corps).toHaveLength(10);
  });

  it("les comptes se lisent mais ne se modifient pas", async () => {
    expect((await appeler("GET", "/utilisateurs")).statut).toBe(200);
    expect((await appeler("PATCH", "/utilisateurs/demo-educateur", { nom: "Autre" })).statut).toBe(403);
    expect((await appeler("POST", "/utilisateurs", { prenom: "A", nom: "B", role: "user" })).statut).toBe(403);
    expect((await appeler("POST", "/auth/change-password", { oldPassword: MOT_DE_PASSE, newPassword: "Autre-Passe-2026" })).statut).toBe(
      403,
    );
  });

  it("change de role sans mot de passe : l'educateur ne voit que son equipe", async () => {
    const r = await appeler("POST", "/demo/role", { role: "educateur" });
    expect(r.statut).toBe(200);
    expect((await appeler("GET", "/auth/me", undefined, r.corps.token)).corps).toMatchObject({ role: "user", clubId: "demo-val" });
    expect((await appeler("GET", "/equipes?clubId=demo-val", undefined, r.corps.token)).corps).toHaveLength(1);
    expect((await appeler("POST", "/demo/role", { role: "admin" })).statut).toBe(400);
  });

  it("toutes les routes demandent une session", async () => {
    for (const [m, c] of [
      ["GET", "/demo"],
      ["GET", "/demo/feuille"],
      ["POST", "/demo/reinitialisation"],
      ["POST", "/demo/role"],
    ])
      expect((await appeler(m, c, m === "POST" ? { role: "referent" } : undefined, null)).statut).toBe(401);
  });

  it("la remise a zero rend l'etat de depart et garde la session du presentateur", async () => {
    await appeler("POST", "/clubs", { nom: "Club importe" });
    const deux = await Promise.all([1, 2].map(() => appeler("POST", "/demo/reinitialisation", {})));
    expect(deux.map((r) => r.statut)).toEqual([200, 200]);
    expect(await valdoise()).toMatchObject({ pts: 21, joues: 10 });
    expect((await appeler("GET", "/clubs")).corps).toHaveLength(10);
    expect((await appeler("GET", "/demo")).corps.feuilleImportee).toBe(false);
  });

  it("sur le vrai site, ces routes n'existent pas", async () => {
    Object.assign(process.env, { MODE_DEMO: "", DB_TYPE: "sqlite", SQLITE_PATH: ":memory:", AUTO_SEED: "false" });
    let modules: { name?: string }[] = [];
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      modules = Reflect.getMetadata("imports", require("@/app.module").AppModule);
    });
    expect(modules.length).toBeGreaterThan(10);
    expect(modules.some((x) => x?.name === "DemoModule")).toBe(false);
  });
});
