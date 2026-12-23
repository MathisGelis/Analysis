import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/lib/api";
import {
  createImportStore, RETENTION_MS, STORAGE_KEY,
  type ImportResult, type ImportStoreDeps, type StorageLike,
} from "@/features/fmi/lib/import-store";

const MIN = 60_000;
const T0 = 1_700_000_000_000;

function memoire(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = v; },
    removeItem: (k) => { delete data[k]; },
  };
}
const pdf = (name: string, content = "%PDF-secret-content") => new File([content], name, { type: "application/pdf" });

/** Promesse que le test resout / rejette a la main. */
function differe<T>() {
  let resolve!: (v: T) => void; let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

let horloge = T0;
const ok: ImportResult = { matchId: "m1", resume: { score: "2-0", titulaires: 22, evenements: 10 }, reimport: false };

function fabrique(over: Partial<ImportStoreDeps> = {}) {
  const storage = memoire();
  const deps: ImportStoreDeps = {
    importer: vi.fn(async () => ok),
    rebuild: vi.fn(async () => null),
    storage,
    now: () => horloge,
    ...over,
  };
  return { deps, storage, store: createImportStore(deps) };
}
const stocke = (s: { data: Record<string, string> }) => JSON.parse(s.data[STORAGE_KEY]);

beforeEach(() => { horloge = T0; vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("liste d'import FMI : persistance entre pages (critere 1)", () => {
  it("un nouveau consommateur voit la meme liste, avec les envois en cours puis termines", async () => {
    const d = differe<ImportResult>();
    const { store } = fabrique({ importer: () => d.promise });
    const lot = store.enqueue([pdf("a.pdf")]);
    await flush();
    const vue1 = store.getState().items;
    expect(vue1.map((e) => [e.name, e.status])).toEqual([["a.pdf", "parsing"]]);
    // "navigation" : un autre consommateur s'abonne plus tard et lit le meme etat
    const vue2 = store.getState().items;
    expect(vue2).toEqual(vue1);
    d.resolve(ok);
    await lot;
    expect(store.getState().items[0]).toMatchObject({ name: "a.pdf", status: "ok", matchId: "m1" });
  });

  it("les fichiers non PDF sont ignores", async () => {
    const { store, deps } = fabrique();
    await store.enqueue([new File(["x"], "notes.txt")]);
    expect(store.getState().items).toEqual([]);
    expect(deps.importer).not.toHaveBeenCalled();
  });

  it("les fichiers sont envoyes un par un dans l'ordre", async () => {
    const appels: string[] = [];
    const { store } = fabrique({ importer: async (f) => { appels.push(f.name); return ok; } });
    await store.enqueue([pdf("a.pdf"), pdf("b.pdf")]);
    expect(appels).toEqual(["a.pdf", "b.pdf"]);
  });
});

describe("envois non interrompus par le demontage de la page (critere 2)", () => {
  it("se desabonner / disposer le consommateur ne bloque pas l'envoi : la promesse se resout et l'etat est mis a jour", async () => {
    const d = differe<ImportResult>();
    const { store, deps } = fabrique({ importer: () => d.promise });
    const listener = vi.fn();
    const off = store.subscribe(listener);
    const lot = store.enqueue([pdf("a.pdf")]);
    await flush();
    off(); // la page d'import est demontee
    listener.mockClear();
    d.resolve(ok);
    await lot;
    expect(store.getState().items[0].status).toBe("ok");
    expect(store.getState().busy).toBe(false);
    expect(deps.rebuild).toHaveBeenCalledTimes(1);   // reconstruction apres le lot, page demontee
    expect(listener).not.toHaveBeenCalled();
  });

  it("la reconstruction admin a lieu une seule fois apres le lot, meme avec des echecs", async () => {
    const rebuild = vi.fn(async () => ({ joueurs: 3, classement: 2 }));
    const { store } = fabrique({
      rebuild,
      importer: async (f) => { if (f.name === "b.pdf") throw Object.assign(new Error("illisible"), { code: "parse_impossible" }); return ok; },
    });
    await store.enqueue([pdf("a.pdf"), pdf("b.pdf")]);
    expect(rebuild).toHaveBeenCalledTimes(1);
    const s = store.getState();
    expect(s.items.map((e) => e.status)).toEqual(["ok", "error"]);
    expect(s.items[1]).toMatchObject({ error: "illisible", code: "parse_impossible" });
    expect(s.derive).toContain("3 joueurs");
  });

  it("une reconstruction qui echoue n'empeche pas la fin du lot", async () => {
    const rebuild = vi.fn(async (_feuilles: number) => { throw new Error("base injoignable"); });
    const { store } = fabrique({ rebuild });
    await store.enqueue([pdf("a.pdf")]);
    expect(rebuild).toHaveBeenCalledWith(1);
    expect(store.getState().busy).toBe(false);
    expect(store.getState().derive).toContain("base injoignable");
  });
});

describe("retention de 10 minutes par entree (critere 3)", () => {
  it("RETENTION_MS vaut 10 minutes", () => { expect(RETENTION_MS).toBe(10 * MIN); });

  it("une entree terminee est gardee a 9 min 59 s et purgee a 10 min 00 s (minuterie reelle)", async () => {
    const { store } = fabrique({ setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as never) });
    await store.enqueue([pdf("a.pdf")]);
    expect(store.getState().items).toHaveLength(1);
    horloge = T0 + 9 * MIN + 59_000;
    vi.advanceTimersByTime(9 * MIN + 59_000);
    expect(store.getState().items).toHaveLength(1);
    horloge = T0 + 10 * MIN;
    vi.advanceTimersByTime(1_000);
    expect(store.getState().items).toHaveLength(0);
  });

  it("purgeExpired : 9m59s garde, 10m00s purge", async () => {
    const { store } = fabrique();
    await store.enqueue([pdf("a.pdf")]);
    horloge = T0 + 10 * MIN - 1_000;
    store.purgeExpired();
    expect(store.getState().items).toHaveLength(1);
    horloge = T0 + 10 * MIN;
    store.purgeExpired();
    expect(store.getState().items).toHaveLength(0);
  });

  it("chaque entree expire 10 min apres SA propre fin", async () => {
    const { store } = fabrique({
      importer: async () => { horloge += 3 * MIN; return ok; },   // chaque envoi dure 3 min
    });
    await store.enqueue([pdf("a.pdf"), pdf("b.pdf")]);           // a finit a T0+3, b a T0+6
    horloge = T0 + 13 * MIN;
    store.purgeExpired();
    expect(store.getState().items.map((e) => e.name)).toEqual(["b.pdf"]);
    horloge = T0 + 16 * MIN;
    store.purgeExpired();
    expect(store.getState().items).toEqual([]);
  });

  it("une entree en cours ou en attente n'est jamais purgee, quel que soit le temps ecoule", async () => {
    const d = differe<ImportResult>();
    const { store } = fabrique({ importer: () => d.promise });
    const lot = store.enqueue([pdf("a.pdf"), pdf("b.pdf")]);
    await flush();
    horloge = T0 + 60 * MIN;
    store.purgeExpired();
    expect(store.getState().items.map((e) => e.status)).toEqual(["parsing", "queued"]);
    d.resolve(ok);
    await lot;
  });

  it("une erreur terminee est purgee comme un succes", async () => {
    const { store } = fabrique({ importer: async () => { throw new Error("x"); } });
    await store.enqueue([pdf("a.pdf")]);
    horloge = T0 + 10 * MIN;
    store.purgeExpired();
    expect(store.getState().items).toEqual([]);
  });

  it("la minuterie est planifiee sur la prochaine echeance puis annulee a dispose", async () => {
    const setTimer = vi.fn(() => "h");
    const clearTimer = vi.fn();
    const { store } = fabrique({ setTimer, clearTimer });
    await store.enqueue([pdf("a.pdf")]);
    expect(setTimer).toHaveBeenLastCalledWith(expect.any(Function), RETENTION_MS);
    store.dispose();
    expect(clearTimer).toHaveBeenCalledWith("h");
  });
});

describe("restauration apres rechargement (critere 4)", () => {
  const entree = (id: string, finishedAt: number, status = "ok") =>
    ({ id, name: `${id}.pdf`, size: 10, status, finishedAt });

  it("restaure les entrees terminees de moins de 10 min et abandonne les plus anciennes", () => {
    horloge = T0 + 20 * MIN;
    const storage = memoire({ [STORAGE_KEY]: JSON.stringify({ owner: null, items: [
      entree("jeune", horloge - (10 * MIN - 1_000)),
      entree("limite", horloge - 10 * MIN),
      entree("vieux", horloge - 30 * MIN, "error"),
    ] }) });
    const { store } = fabrique({ storage });
    expect(store.getState().items.map((e) => e.id)).toEqual(["jeune"]);
    expect(stocke({ data: storage.data }).items.map((e: { id: string }) => e.id)).toEqual(["jeune"]);
  });

  it("n'a pas d'envoi en cours : les entrees en cours ou en attente stockees ne sont pas restaurees", () => {
    const storage = memoire({ [STORAGE_KEY]: JSON.stringify({ owner: null, items: [
      { id: "p", name: "p.pdf", size: 1, status: "parsing" },
      { id: "q", name: "q.pdf", size: 1, status: "queued", finishedAt: T0 },
      entree("f", T0),
    ] }) });
    const { store } = fabrique({ storage });
    expect(store.getState().items.map((e) => e.id)).toEqual(["f"]);
    expect(store.getState().busy).toBe(false);
  });

  it("round trip : un nouveau store sur le meme stockage retrouve les entrees terminees", async () => {
    const { store, storage } = fabrique();
    await store.enqueue([pdf("a.pdf")]);
    horloge = T0 + 2 * MIN;
    const { store: apres } = fabrique({ storage });
    expect(apres.getState().items).toEqual(store.getState().items);
  });

  it("une entree restauree est purgee 10 min apres sa fin d'origine", () => {
    const storage = memoire({ [STORAGE_KEY]: JSON.stringify({ owner: null, items: [entree("a", T0)] }) });
    horloge = T0 + 5 * MIN;
    const setTimer = vi.fn(() => "h");
    fabrique({ storage, setTimer });
    expect(setTimer).toHaveBeenCalledWith(expect.any(Function), 5 * MIN);
  });

  it("un JSON corrompu ou un stockage d'un autre proprietaire est ignore et efface", () => {
    for (const brut of ["{pas du json", JSON.stringify({ owner: "autre", items: [entree("a", T0)] }), JSON.stringify({ owner: null, items: "x" })]) {
      const storage = memoire({ [STORAGE_KEY]: brut });
      const { store } = fabrique({ storage, ownerId: brut.includes("autre") ? "moi" : null });
      expect(store.getState().items).toEqual([]);
      expect(storage.data[STORAGE_KEY]).toBeUndefined();
    }
  });

  it("sans stockage disponible (null) le store fonctionne en memoire", async () => {
    const { store } = fabrique({ storage: null });
    await store.enqueue([pdf("a.pdf")]);
    expect(store.getState().items).toHaveLength(1);
  });
});

describe("deconnexion / changement de session (critere 5)", () => {
  it("setOwner(null) apres une session connectee vide l'etat et le stockage", async () => {
    const { store, storage } = fabrique({ ownerId: "u1" });
    await store.enqueue([pdf("a.pdf")]);
    expect(storage.data[STORAGE_KEY]).toBeDefined();
    store.setOwner(null);
    expect(store.getState().items).toEqual([]);
    expect(storage.data[STORAGE_KEY]).toBeUndefined();
  });

  it("un autre utilisateur ne voit pas la liste du precedent", async () => {
    const { store, storage } = fabrique({ ownerId: "u1" });
    await store.enqueue([pdf("a.pdf")]);
    store.setOwner("u2");
    expect(store.getState().items).toEqual([]);
    expect(storage.data[STORAGE_KEY]).toBeUndefined();
    const { store: autre } = fabrique({ storage, ownerId: "u2" });
    expect(autre.getState().items).toEqual([]);
  });

  it("le meme proprietaire ne vide rien", async () => {
    const { store } = fabrique({ ownerId: "u1" });
    await store.enqueue([pdf("a.pdf")]);
    store.setOwner("u1");
    expect(store.getState().items).toHaveLength(1);
  });

  it("clear vide aussi la file : un lot en cours n'ecrit plus rien apres la deconnexion", async () => {
    const d = differe<ImportResult>();
    const { store, storage } = fabrique({ importer: () => d.promise, ownerId: "u1" });
    const lot = store.enqueue([pdf("a.pdf"), pdf("b.pdf")]);
    await flush();
    store.clear();
    d.resolve(ok);
    await lot;
    expect(store.getState()).toMatchObject({ items: [], busy: false });
    expect(storage.data[STORAGE_KEY]).toBeUndefined();
  });

  it("clear notifie les abonnes", async () => {
    const { store } = fabrique();
    await store.enqueue([pdf("a.pdf")]);
    const l = vi.fn();
    store.subscribe(l);
    store.clear();
    expect(l).toHaveBeenCalled();
  });
});

describe("donnees stockees : metadonnees d'affichage uniquement (critere 6)", () => {
  it("le stockage ne contient ni le contenu du fichier ni l'objet File", async () => {
    const { store, storage } = fabrique();
    await store.enqueue([pdf("a.pdf", "%PDF-1.4 CONTENU-SECRET-JOUEUR")]);
    const brut = storage.data[STORAGE_KEY];
    expect(brut).not.toContain("CONTENU-SECRET");
    expect(brut).not.toContain("%PDF");
    const { items } = JSON.parse(brut);
    const autorises = ["id", "name", "size", "status", "matchId", "resume", "reimport", "error", "code", "avertissements", "finishedAt"];
    for (const e of items) expect(Object.keys(e).filter((k) => !autorises.includes(k))).toEqual([]);
  });

  it("seules les entrees terminees sont ecrites (jamais en cours ni en attente)", async () => {
    const d = differe<ImportResult>();
    const { store, storage } = fabrique({ importer: () => d.promise });
    const lot = store.enqueue([pdf("a.pdf")]);
    await flush();
    expect(storage.data[STORAGE_KEY]).toBeUndefined();
    d.resolve(ok);
    await lot;
    expect(stocke(storage).items).toHaveLength(1);
  });

  it("les champs inattendus d'un stockage altere ne sont pas repris dans l'etat", () => {
    const storage = memoire({ [STORAGE_KEY]: JSON.stringify({ owner: null, items: [
      { id: "a", name: "a.pdf", size: 1, status: "ok", finishedAt: T0, contenu: "SECRET", file: { x: 1 } },
    ] }) });
    const { store } = fabrique({ storage });
    expect(store.getState().items[0]).not.toHaveProperty("contenu");
    expect(store.getState().items[0]).not.toHaveProperty("file");
  });
});

describe("travail ajoute pendant une reconstruction (file unique)", () => {
  it("(a) fichiers ajoutes pendant la reconstruction du lot : traites, 2e reconstruction, rien en attente", async () => {
    const r1 = differe<null>();
    let appels = 0;
    const rebuild = vi.fn(() => (++appels === 1 ? r1.promise : Promise.resolve(null)));
    const { store } = fabrique({ rebuild, importer: async (f) => { if (f.name === "c.pdf") throw new Error("ko"); return ok; } });
    const lot = store.enqueue([pdf("a.pdf")]);
    await flush();
    expect(rebuild).toHaveBeenCalledTimes(1);               // le lot est en reconstruction
    const second = store.enqueue([pdf("b.pdf"), pdf("c.pdf")]);
    r1.resolve(null);
    await Promise.all([lot, second]);
    expect(rebuild).toHaveBeenCalledTimes(2);
    expect(store.getState().items.map((e) => e.status)).toEqual(["ok", "ok", "error"]);
    expect(store.getState().busy).toBe(false);
  });

  it("(b) fichiers ajoutes pendant rebuildNow : traites ensuite, busy reste vrai jusqu'a la fin", async () => {
    const r1 = differe<null>();
    const imp = differe<ImportResult>();
    let appels = 0;
    const rebuild = vi.fn(() => (++appels === 1 ? r1.promise : Promise.resolve(null)));
    const { store } = fabrique({ rebuild, importer: () => imp.promise });
    const manuel = store.rebuildNow();
    await flush();
    expect(store.getState().busy).toBe(true);
    const ajout = store.enqueue([pdf("a.pdf")]);
    await flush();
    expect(store.getState().items[0].status).toBe("queued");   // pas avant la fin de la reconstruction
    r1.resolve(null);
    await flush();
    expect(store.getState().busy).toBe(true);
    expect(store.getState().items[0].status).toBe("parsing");
    imp.resolve(ok);
    await Promise.all([manuel, ajout]);
    expect(store.getState().items[0].status).toBe("ok");
    expect(store.getState().busy).toBe(false);
  });

  it("(c) rebuildNow pendant un lot ou sa reconstruction est sans effet", async () => {
    const imp = differe<ImportResult>();
    const r = differe<null>();
    let phase = 0;
    const rebuild = vi.fn(() => { phase++; return r.promise; });
    const { store } = fabrique({ rebuild, importer: () => imp.promise });
    const lot = store.enqueue([pdf("a.pdf")]);
    await flush();
    await store.rebuildNow();                                // pendant l'envoi
    expect(rebuild).not.toHaveBeenCalled();
    imp.resolve(ok);
    await flush();
    expect(rebuild).toHaveBeenCalledTimes(1);                // reconstruction du lot en cours
    await store.rebuildNow();                                // pendant la reconstruction
    expect(rebuild).toHaveBeenCalledTimes(1);
    r.resolve(null);
    await lot;
    expect(phase).toBe(1);
  });

  it("(d) une fois stabilise : busy faux, aucune entree en attente ni en cours", async () => {
    const { store } = fabrique();
    await Promise.all([store.enqueue([pdf("a.pdf")]), store.enqueue([pdf("b.pdf")]), store.rebuildNow()]);
    const s = store.getState();
    expect(s.busy).toBe(false);
    expect(s.progression).toBeNull();
    expect(s.items.filter((e) => e.status === "queued" || e.status === "parsing")).toEqual([]);
    expect(s.items).toHaveLength(2);
  });

  it("un refus de l'API s'affiche par sa raison, pas par le JSON brut, et garde son code", async () => {
    const { store } = fabrique({
      importer: vi.fn(async () => {
        throw new ApiError(400, "/fmi/import", { message: "FMI invalide ou illisible : score manquant. Aucun match n'a ete cree.", code: "fmi_invalide", statusCode: 400 });
      }),
    });
    await store.enqueue([pdf("a.pdf")]);
    const it1 = store.getState().items[0];
    expect(it1.status).toBe("error");
    expect(it1.error).toBe("FMI invalide ou illisible : score manquant. Aucun match n'a ete cree.");
    expect(it1.code).toBe("fmi_invalide");
  });
});
