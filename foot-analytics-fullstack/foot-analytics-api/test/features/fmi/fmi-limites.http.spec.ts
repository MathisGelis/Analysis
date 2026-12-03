// Limites de depot des feuilles de match FMI (issue #41) : taille, type, nombre de fichiers, duree et parallelisme du parser.
// L'API est reelle (gardes, intercepteurs de fichiers) ; seul le processus Python est simule : aucun parser n'est lance.

import { spawnSync } from "child_process";
import { readFileSync } from "fs";
import { join } from "path";
import { promisify } from "util";
import { EventEmitter } from "events";

import { AppTest, creerAppTest } from "@test/support/app-test";
import neuville from "@test/support/fixtures/fmi-reference.parsed.json";

type Comportement = "ok" | "lent" | "suspendu" | "reel";

/** Etat du faux parser, partage avec la fabrique de mock (prefixe `mock` exige par jest). */
const mockParser = {
  appels: 0,
  actifs: 0,
  maxActifs: 0,
  tues: 0,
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
  let fini = false;
  const finir = (err: any, stdout = "", stderr = "") => {
    if (fini) return;
    fini = true;
    mockParser.actifs--;
    clearTimeout(minuteur);
    clearTimeout(delai);
    cb?.(err, stdout, stderr);
  };
  child.kill = jest.fn(() => {
    mockParser.tues++;
    finir(Object.assign(new Error("Command failed: python3 /secret/path/parser.py"), { killed: true, signal: "SIGTERM" }));
    return true;
  });
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.stdin = { end: jest.fn(), write: jest.fn(), on: jest.fn() };

  // Comme Node : un `timeout` passe a execFile tue le fils.
  const minuteur = opts.timeout ? setTimeout(() => child.kill(), opts.timeout) : undefined;
  const delai =
    mockParser.comportement === "suspendu"
      ? undefined
      : setTimeout(() => finir(null, JSON.stringify(neuville), ""), mockParser.comportement === "lent" ? mockParser.delaiMs : 5);
  return child;
}
// `promisify(execFile)` doit rendre { stdout, stderr } comme le vrai execFile.
(mockExecFile as any)[promisify.custom] = (...args: any[]) =>
  new Promise((resolve, reject) => {
    const enfant = mockExecFile(...args, (err: any, stdout: string, stderr: string) =>
      err ? reject(Object.assign(err, { stdout, stderr })) : resolve({ stdout, stderr }),
    );
    void enfant;
  });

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

const LIMITES = ["FMI_MAX_FILE_BYTES", "FMI_MAX_FILES", "FMI_PARSE_TIMEOUT_MS", "FMI_MAX_CONCURRENT_PARSES"];

function reinitialiserParser() {
  Object.assign(mockParser, { appels: 0, actifs: 0, maxActifs: 0, tues: 0, options: [], comportement: "ok", delaiMs: 60 });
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
  beforeEach(reinitialiserParser);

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
    expect(reponses.every((r) => r.statut < 500)).toBe(true);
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
  beforeEach(reinitialiserParser);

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

  it("le parser est lance avec un delai de 30 s par defaut", async () => {
    await deposer(t, jeton, "import", [{ nom: "a.pdf", contenu: PDF_ANONYME }]);
    expect(mockParser.options[0]?.timeout).toBe(30_000);
  });
});
