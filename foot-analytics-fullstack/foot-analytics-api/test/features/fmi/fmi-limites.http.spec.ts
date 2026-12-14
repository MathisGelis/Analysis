// Limites de depot des feuilles de match FMI (issue #41) : taille, type, nombre de fichiers, duree et parallelisme du parser.
// L'API est reelle (gardes, intercepteurs de fichiers) ; seul le processus Python est simule : aucun parser n'est lance.

import { spawnSync } from "child_process";
import { readFileSync } from "fs";
import { join } from "path";
import { EventEmitter } from "events";

import { AppTest, creerAppTest } from "@test/support/app-test";
import neuville from "@test/support/fixtures/fmi-reference.parsed.json";

type Comportement = "ok" | "lent" | "suspendu" | "reel" | "maxbuffer" | "tueExterne";

/** Etat du faux parser, partage avec la fabrique de mock (prefixe `mock` exige par jest). */
const mockParser = {
  appels: 0,
  actifs: 0,
  maxActifs: 0,
  tues: 0,
  signaux: [] as { cible: number; signal: any }[],
  fils: new Map<number, any>(),
  prochainPid: 900_000,
  options: [] as any[],
  comportement: "ok" as Comportement,
  delaiMs: 60,
};

function mockExecFile(...args: any[]) {
  if (mockParser.comportement === "reel") return (jest.requireActual("child_process") as any).execFile(...args);
  const cb = typeof args[args.length - 1] === "function" ? args[args.length - 1] : undefined;
  const opts = args.find((a) => a && typeof a === "object" && !Array.isArray(a)) ?? {};
  mockParser.appels++;
  mockParser.options.push(opts);
  mockParser.actifs++;
  mockParser.maxActifs = Math.max(mockParser.maxActifs, mockParser.actifs);

  const child: any = new EventEmitter();
  child.pid = mockParser.prochainPid++;
  mockParser.fils.set(child.pid, child);
  let fini = false;
  const finir = (err: any, stdout = "", stderr = "") => {
    if (fini) return;
    fini = true;
    mockParser.actifs--;
    mockParser.fils.delete(child.pid);
    clearTimeout(delai);
    cb?.(err, stdout, stderr);
  };
  child.tuer = () => {
    mockParser.tues++;
    finir(Object.assign(new Error("Command failed: python3 /secret/path/parser.py"), { killed: true, signal: "SIGKILL" }));
  };
  child.kill = jest.fn(() => {
    child.tuer();
    return true;
  });
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stdin = { end: jest.fn(), write: jest.fn(), on: jest.fn() };

  const c = mockParser.comportement;
  const delai =
    c === "suspendu"
      ? undefined
      : c === "maxbuffer"
        ? setTimeout(
            () => finir(Object.assign(new RangeError("stdout maxBuffer length exceeded"), { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" })),
            5,
          )
        : c === "tueExterne"
          ? setTimeout(() => finir(Object.assign(new Error("Command failed"), { killed: false, signal: "SIGKILL" })), 5)
          : setTimeout(() => finir(null, JSON.stringify(neuville), ""), c === "lent" ? mockParser.delaiMs : 5);
  return child;
}
// Le service tue le groupe de processus (process.kill(-pid, ...)) : on intercepte, sans jamais signaler un vrai processus.
function installerEspionKill() {
  return jest.spyOn(process, "kill").mockImplementation(((pid: number, signal?: any) => {
    mockParser.signaux.push({ cible: pid, signal });
    mockParser.fils.get(Math.abs(pid))?.tuer();
    return true;
  }) as any);
}

jest.mock("child_process", () => ({ ...jest.requireActual("child_process"), execFile: (...a: any[]) => mockExecFile(...a) }));
jest.mock("node:child_process", () => ({ ...jest.requireActual("child_process"), execFile: (...a: any[]) => mockExecFile(...a) }));

const PDF_ANONYME = readFileSync(join(__dirname, "../../../parser/tests/fixtures/FMI_reference_anonyme.pdf"));
/** Un faux PDF synthetique : bonne signature, contenu quelconque. */
const faussePdf = (octets = 200) => Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(Math.max(0, octets - 9), 0x20)]);

async function deposer(t: AppTest, jeton: string, route: "import" | "import-batch", fichiers: { nom: string; contenu: Buffer }[]) {
  const fd = new FormData();
  const champ = route === "import" ? "file" : "files";
  for (const f of fichiers) fd.append(champ, new Blob([new Uint8Array(f.contenu)], { type: "application/pdf" }), f.nom);
  const base = `${(await t.app.getUrl()).replace("[::1]", "localhost")}/api`;
  const res = await fetch(`${base}/fmi/${route}`, { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: fd });
  const texte = await res.text();
  let corps: any = texte;
  try {
    corps = texte ? JSON.parse(texte) : null;
  } catch {
    /* texte brut */
  }
  return { statut: res.status, corps, texte };
}

const LIMITES = [
  "FMI_MAX_FILE_BYTES",
  "FMI_MAX_FILES",
  "FMI_PARSE_TIMEOUT_MS",
  "FMI_MAX_CONCURRENT_PARSES",
  "FMI_MAX_QUEUE",
  "FMI_BATCH_MAX_TIMEOUT_MS",
];

function reinitialiserParser() {
  Object.assign(mockParser, {
    appels: 0,
    actifs: 0,
    maxActifs: 0,
    tues: 0,
    signaux: [],
    fils: new Map(),
    options: [],
    comportement: "ok",
    delaiMs: 60,
  });
}

describe("FMI : limites de depot (valeurs configurees)", () => {
  let t: AppTest;
  let jeton: string;

  beforeAll(async () => {
    for (const k of LIMITES) delete process.env[k];
    process.env.FMI_MAX_FILE_BYTES = "100000";
    process.env.FMI_MAX_FILES = "3";
    process.env.FMI_PARSE_TIMEOUT_MS = "200";
    process.env.FMI_MAX_CONCURRENT_PARSES = "2";
    t = await creerAppTest();
    jeton = (await t.compte({ login: "AFMI", role: "admin" })).jeton;
  });
  afterAll(async () => {
    await t.fermer();
    for (const k of LIMITES) delete process.env[k];
  });
  beforeEach(() => {
    reinitialiserParser();
    installerEspionKill();
  });
  afterEach(() => jest.restoreAllMocks());

  it("un fichier au-dessus de la taille limite : 413, le parser n'est pas lance", async () => {
    const r = await deposer(t, jeton, "import", [{ nom: "gros.pdf", contenu: faussePdf(100_000 + 1024) }]);
    expect(r.statut).toBe(413);
    expect(mockParser.appels).toBe(0);
  });

  it("un fichier trop gros dans un lot : 413, le parser n'est pas lance", async () => {
    const r = await deposer(t, jeton, "import-batch", [
      { nom: "petit.pdf", contenu: faussePdf(100) },
      { nom: "gros.pdf", contenu: faussePdf(100_000 + 1024) },
    ]);
    expect(r.statut).toBe(413);
    expect(mockParser.appels).toBe(0);
  });

  it("un fichier qui ne commence pas par %PDF- : 400, le parser n'est pas lance", async () => {
    const r = await deposer(t, jeton, "import", [{ nom: "faux.pdf", contenu: Buffer.from("MZ\x90\x00 pas un pdf du tout") }]);
    expect(r.statut).toBe(400);
    expect(mockParser.appels).toBe(0);
  });

  it("un fichier vide : 400, le parser n'est pas lance", async () => {
    const r = await deposer(t, jeton, "import", [{ nom: "vide.pdf", contenu: Buffer.alloc(0) }]);
    expect(r.statut).toBeGreaterThanOrEqual(400);
    expect(r.statut).toBeLessThan(500);
    expect(mockParser.appels).toBe(0);
  });

  it("une signature %PDF- qui n'est pas au tout debut est refusee (400), meme avec un nom en .pdf", async () => {
    const r = await deposer(t, jeton, "import", [{ nom: "decale.pdf", contenu: Buffer.concat([Buffer.from("\n  "), faussePdf(100)]) }]);
    expect(r.statut).toBe(400);
    expect(mockParser.appels).toBe(0);
  });

  it("un seul faux PDF dans un lot refuse le depot (400) sans lancer de parser", async () => {
    const r = await deposer(t, jeton, "import-batch", [
      { nom: "bon.pdf", contenu: faussePdf(100) },
      { nom: "faux.pdf", contenu: Buffer.from("<html>pas un pdf</html>") },
    ]);
    expect(r.statut).toBe(400);
    expect(mockParser.appels).toBe(0);
  });

  it("plus de fichiers que la limite dans un lot : erreur 4xx, le parser n'est pas lance", async () => {
    const fichiers = Array.from({ length: 4 }, (_, i) => ({ nom: `f${i}.pdf`, contenu: faussePdf(100) }));
    const r = await deposer(t, jeton, "import-batch", fichiers);
    expect(r.statut).toBeGreaterThanOrEqual(400);
    expect(r.statut).toBeLessThan(500);
    expect(mockParser.appels).toBe(0);
  });

  it("le depot unitaire n'accepte pas plusieurs fichiers dans le champ file : 4xx, le parser n'est pas lance", async () => {
    const fd = new FormData();
    fd.append("file", new Blob([new Uint8Array(faussePdf(100))]), "a.pdf");
    fd.append("file", new Blob([new Uint8Array(faussePdf(100))]), "b.pdf");
    const base = `${(await t.app.getUrl()).replace("[::1]", "localhost")}/api`;
    const res = await fetch(`${base}/fmi/import`, { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: fd });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(mockParser.appels).toBe(0);
  });

  it("sans jeton : 401 et aucun parser lance", async () => {
    const r = await deposer(t, "", "import", [{ nom: "a.pdf", contenu: faussePdf(100) }]);
    expect(r.statut).toBe(401);
    expect(mockParser.appels).toBe(0);
  });

  it("un parser qui depasse le delai est tue et la requete echoue proprement, sans detail interne", async () => {
    mockParser.comportement = "suspendu";
    const debut = Date.now();
    const r = await deposer(t, jeton, "import", [{ nom: "lent.pdf", contenu: faussePdf(100) }]);

    expect(mockParser.appels).toBe(1);
    expect(mockParser.tues).toBeGreaterThanOrEqual(1);
    expect(mockParser.actifs).toBe(0);
    expect(Date.now() - debut).toBeLessThan(10_000);
    expect(r.statut).toBe(504);
    expect(r.texte).not.toMatch(/python|parser\.py|secret|SIGTERM|\/Users|stack/i);
  });

  it("un lot dont le parser depasse le delai (delai x nombre de fichiers) : 504, enfant tue, sans detail interne", async () => {
    mockParser.comportement = "suspendu";
    const debut = Date.now();
    const r = await deposer(t, jeton, "import-batch", [
      { nom: "a.pdf", contenu: faussePdf(100) },
      { nom: "b.pdf", contenu: faussePdf(100) },
      { nom: "c.pdf", contenu: faussePdf(100) },
    ]);
    const duree = Date.now() - debut;
    expect(r.statut).toBe(504);
    expect(mockParser.tues).toBeGreaterThanOrEqual(1);
    expect(mockParser.actifs).toBe(0);
    // 3 fichiers x 200 ms : le delai effectif du lot est de 600 ms, pas 200 ms.
    expect(duree).toBeGreaterThanOrEqual(550);
    expect(duree).toBeLessThan(10_000);
    expect(r.texte).not.toMatch(/python|parser\.py|secret|SIGTERM|\/Users/i);
  });

  it("jamais plus de 2 parsers en meme temps, les autres requetes attendent leur tour", async () => {
    mockParser.comportement = "lent";
    mockParser.delaiMs = 60;
    const reponses = await Promise.all(
      Array.from({ length: 5 }, (_, i) => deposer(t, jeton, "import", [{ nom: `s${i}.pdf`, contenu: faussePdf(100) }])),
    );
    expect(reponses.map((r) => r.statut)).toEqual(Array(5).fill(201));
    expect(mockParser.appels).toBe(5);
    expect(mockParser.maxActifs).toBeLessThanOrEqual(2);
    expect(mockParser.actifs).toBe(0);
  });

  it("un PDF valide passe les controles de depot et atteint le parser une fois", async () => {
    await deposer(t, jeton, "import", [{ nom: "FMI_reference_anonyme.pdf", contenu: PDF_ANONYME }]);
    expect(mockParser.appels).toBe(1);
  });

  // Vrai parser Python : ne tourne que si pdfplumber est installe (comme l'E2E).
  const pythonPret = spawnSync("python3", ["-c", "import pdfplumber"]).status === 0;
  (pythonPret ? it : it.skip)("la feuille anonymisee de reference est toujours importee (201) avec le vrai parser", async () => {
    mockParser.comportement = "reel";
    // Le vrai parser met environ 700 ms : le delai de 200 ms des autres tests le tuerait (504).
    process.env.FMI_PARSE_TIMEOUT_MS = "30000";
    const r = await deposer(t, jeton, "import", [{ nom: "FMI_reference_anonyme.pdf", contenu: PDF_ANONYME }]);
    expect(r.statut).toBe(201);
    expect(r.corps.ok).not.toBe(false);
  });
});

describe("FMI : limites par defaut (10 Mo, 20 fichiers, 2 parsers, 30 s)", () => {
  let t: AppTest;
  let jeton: string;

  beforeAll(async () => {
    for (const k of LIMITES) delete process.env[k];
    t = await creerAppTest();
    jeton = (await t.compte({ login: "ADEFAUT", role: "admin" })).jeton;
  });
  afterAll(() => t.fermer());
  beforeEach(() => {
    reinitialiserParser();
    installerEspionKill();
  });
  afterEach(() => jest.restoreAllMocks());

  it("10 Mo + 1 octet : 413 sans parser", async () => {
    const r = await deposer(t, jeton, "import", [{ nom: "enorme.pdf", contenu: faussePdf(10 * 1024 * 1024 + 1) }]);
    expect(r.statut).toBe(413);
    expect(mockParser.appels).toBe(0);
  });

  it("21 fichiers dans un lot : 4xx sans parser", async () => {
    const fichiers = Array.from({ length: 21 }, (_, i) => ({ nom: `f${i}.pdf`, contenu: faussePdf(50) }));
    const r = await deposer(t, jeton, "import-batch", fichiers);
    expect(r.statut).toBeGreaterThanOrEqual(400);
    expect(r.statut).toBeLessThan(500);
    expect(mockParser.appels).toBe(0);
  });

  it("le parser est lance dans son propre groupe de processus (detached), sans option timeout", async () => {
    await deposer(t, jeton, "import", [{ nom: "a.pdf", contenu: PDF_ANONYME }]);
    expect(mockParser.options[0]?.detached).toBe(true);
    expect(mockParser.options[0]?.timeout).toBeUndefined();
  });

  it("un parse sans fin est tue apres le delai par defaut de 30 s (minuteurs simules)", async () => {
    mockParser.comportement = "suspendu";
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      const reponse = deposer(t, jeton, "import", [{ nom: "a.pdf", contenu: PDF_ANONYME }]);
      // Laisse la requete atteindre le parser avant d'avancer l'horloge.
      for (let i = 0; i < 200_000 && mockParser.appels === 0; i++) await new Promise((r) => setImmediate(r));
      expect(mockParser.appels).toBe(1);
      await jest.advanceTimersByTimeAsync(29_000);
      expect(mockParser.tues).toBe(0);
      await jest.advanceTimersByTimeAsync(2_000);
      expect(mockParser.tues).toBe(1);
      expect((await reponse).statut).toBe(504);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("FMI : liberation des places, file d'attente et plafond de lot", () => {
  let t: AppTest;
  let jeton: string;

  beforeAll(async () => {
    for (const k of LIMITES) delete process.env[k];
    process.env.FMI_MAX_FILES = "10";
    process.env.FMI_PARSE_TIMEOUT_MS = "200";
    process.env.FMI_MAX_CONCURRENT_PARSES = "1";
    process.env.FMI_MAX_QUEUE = "2";
    process.env.FMI_BATCH_MAX_TIMEOUT_MS = "300";
    t = await creerAppTest();
    jeton = (await t.compte({ login: "AFILE", role: "admin" })).jeton;
  });
  afterAll(async () => {
    await t.fermer();
    for (const k of LIMITES) delete process.env[k];
  });
  beforeEach(() => {
    reinitialiserParser();
    installerEspionKill();
  });
  afterEach(() => jest.restoreAllMocks());

  const un = () => deposer(t, jeton, "import", [{ nom: "a.pdf", contenu: faussePdf(100) }]);

  it("apres un parse qui depasse le delai (504), la place est liberee : le suivant est traite", async () => {
    mockParser.comportement = "suspendu";
    expect((await un()).statut).toBe(504);
    mockParser.comportement = "ok";
    expect((await un()).statut).toBe(201);
    expect(mockParser.appels).toBe(2);
  });

  it("apres un parse en echec (400), la place est liberee : le suivant est traite", async () => {
    mockParser.comportement = "maxbuffer";
    expect((await un()).statut).toBe(400);
    mockParser.comportement = "ok";
    expect((await un()).statut).toBe(201);
  });

  it("file pleine : les requetes en trop recoivent 503 tout de suite, les autres sont servies", async () => {
    mockParser.comportement = "lent";
    mockParser.delaiMs = 150;
    // 1 en cours + 2 en attente (FMI_MAX_QUEUE=2) = 3 servies ; les 3 suivantes sont refusees.
    const debut = Date.now();
    const reponses = await Promise.all(Array.from({ length: 6 }, un));
    const statuts = reponses.map((r) => r.statut).sort();
    expect(statuts.filter((s) => s === 503)).toHaveLength(3);
    expect(statuts.filter((s) => s === 201)).toHaveLength(3);
    expect(mockParser.appels).toBe(3);
    expect(mockParser.maxActifs).toBe(1);
    expect(Date.now() - debut).toBeLessThan(5_000);
  });

  it("le delai d'un lot est plafonne par FMI_BATCH_MAX_TIMEOUT_MS meme avec beaucoup de fichiers", async () => {
    mockParser.comportement = "suspendu";
    const debut = Date.now();
    const r = await deposer(
      t,
      jeton,
      "import-batch",
      Array.from({ length: 10 }, (_, i) => ({ nom: `f${i}.pdf`, contenu: faussePdf(100) })),
    ); // 10 x 200 ms = 2 s sans plafond ; le plafond est de 300 ms
    const duree = Date.now() - debut;
    expect(r.statut).toBe(504);
    expect(mockParser.tues).toBe(1);
    expect(duree).toBeGreaterThanOrEqual(250);
    expect(duree).toBeLessThan(1_500);
  });

  it("le timeout tue tout le groupe de processus : process.kill(-pid, SIGKILL)", async () => {
    mockParser.comportement = "suspendu";
    await un();
    expect(mockParser.signaux).toHaveLength(1);
    expect(mockParser.signaux[0].cible).toBeLessThan(0);
    expect(mockParser.signaux[0].signal).toBe("SIGKILL");
  });

  it("un depassement de maxBuffer n'est pas un timeout : 400, pas 504, mais le groupe de processus est tue (-pid, SIGKILL)", async () => {
    mockParser.comportement = "maxbuffer";
    const r = await un();
    expect(r.statut).toBe(400);
    expect(mockParser.signaux).toHaveLength(1);
    expect(mockParser.signaux[0].cible).toBeLessThan(0);
    expect(mockParser.signaux[0].signal).toBe("SIGKILL");
  });

  it("un parseur tue de l'exterieur n'est pas un timeout : 400, pas 504", async () => {
    mockParser.comportement = "tueExterne";
    expect((await un()).statut).toBe(400);
  });
});
