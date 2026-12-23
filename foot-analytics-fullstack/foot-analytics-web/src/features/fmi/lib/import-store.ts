// src/features/fmi/lib/import-store.ts
//
// Liste des imports FMI, hors de tout composant React : les envois continuent quand la page d'import est demontee,
// et les entrees terminees restent visibles RETENTION_MS apres LEUR PROPRE fin (purge entree par entree).
// Les entrees terminees sont gardees dans sessionStorage (metadonnees d'affichage uniquement : jamais le contenu du
// fichier ni l'objet File, qui ne vivent que dans la file en memoire). Les envois en cours ne sont pas restaures.
// Horloge, stockage, minuteries et appels reseau sont injectables pour les tests.

export const RETENTION_MS = 10 * 60 * 1000;
export const STORAGE_KEY = "fa:fmi-imports:v1";

export type ImportStatus = "queued" | "parsing" | "ok" | "error";

/** Metadonnees d'affichage d'une entree (aucun contenu de fichier). */
export interface ImportEntry {
  id: string;
  name: string;
  size: number;
  status: ImportStatus;
  matchId?: string;
  resume?: { score: string; titulaires: number; evenements: number };
  reimport?: boolean;
  error?: string;
  /** Raison de l'echec cote backend (parse_impossible | fmi_invalide | erreur_interne). */
  code?: string;
  /** Points d'attention : import reussi mais donnees partielles. */
  avertissements?: string[];
  /** Instant de fin (ms epoch) : present uniquement pour "ok" et "error". */
  finishedAt?: number;
}

export interface ImportState {
  items: ImportEntry[];
  busy: boolean;
  progression: string | null;
  derive: string | null;
}

export interface ImportResult {
  matchId?: string;
  resume?: ImportEntry["resume"];
  reimport?: boolean;
  avertissements?: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ImportStoreDeps {
  /** Envoie un PDF (POST /fmi/import?recompute=false). Peut rejeter avec `{ message, code? }`. */
  importer: (file: File) => Promise<ImportResult>;
  /** Reconstruction effectifs + classement ; renvoie null si le compte n'y a pas droit (rien importe et pas administrateur). */
  rebuild: (feuillesImportees: number) => Promise<{ joueurs?: number; classement?: number } | null>;
  /** Defaut : sessionStorage du navigateur, absent cote serveur. */
  storage?: StorageLike | null;
  /** Defaut : Date.now. */
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  retentionMs?: number;
  /** Proprietaire de la liste (id utilisateur) : une autre valeur vide la liste et le stockage. */
  ownerId?: string | null;
}

export interface ImportStore {
  getState(): ImportState;
  subscribe(listener: () => void): () => void;
  /** Ajoute des PDF (les autres fichiers sont ignores) et lance l'envoi un par un. Resolu en fin de lot. */
  enqueue(files: File[]): Promise<void>;
  /** Reconstruction manuelle (administrateurs). */
  rebuildNow(): Promise<void>;
  /** Retire les entrees terminees depuis plus de retentionMs (appele aussi par la minuterie interne). */
  purgeExpired(): void;
  /** Change de proprietaire (connexion, deconnexion) : vide l'etat, la file et le stockage si l'id differe. */
  setOwner(ownerId: string | null): void;
  /** Vide tout (etat, file, stockage). */
  clear(): void;
  dispose(): void;
}

interface Persisted { owner: string | null; items: ImportEntry[] }

function estTermine(e: ImportEntry): boolean {
  return (e.status === "ok" || e.status === "error") && typeof e.finishedAt === "number";
}

/** Ne garde que les champs d'affichage connus : un contenu inattendu dans le stockage n'est jamais repris. */
function nettoyer(raw: unknown): ImportEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.name !== "string" || typeof r.size !== "number") return null;
  if ((r.status !== "ok" && r.status !== "error") || typeof r.finishedAt !== "number") return null;
  const e: ImportEntry = { id: r.id, name: r.name, size: r.size, status: r.status, finishedAt: r.finishedAt };
  if (typeof r.matchId === "string") e.matchId = r.matchId;
  const rs = r.resume as Record<string, unknown> | undefined;
  if (rs && typeof rs.score === "string" && typeof rs.titulaires === "number" && typeof rs.evenements === "number") {
    e.resume = { score: rs.score, titulaires: rs.titulaires, evenements: rs.evenements };
  }
  if (typeof r.reimport === "boolean") e.reimport = r.reimport;
  if (typeof r.error === "string") e.error = r.error;
  if (typeof r.code === "string") e.code = r.code;
  if (Array.isArray(r.avertissements)) e.avertissements = r.avertissements.filter((a): a is string => typeof a === "string");
  return e;
}

function stockageParDefaut(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function createImportStore(deps: ImportStoreDeps): ImportStore {
  const now = deps.now ?? (() => Date.now());
  const retention = deps.retentionMs ?? RETENTION_MS;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const storage = deps.storage === undefined ? stockageParDefaut() : deps.storage;

  let owner: string | null = deps.ownerId ?? null;
  let state: ImportState = { items: [], busy: false, progression: null, derive: null };
  const listeners = new Set<() => void>();
  let timer: unknown = null;
  // Fichiers en attente d'envoi, par id d'entree : en memoire uniquement, jamais persistes.
  let queue: { id: string; file: File }[] = [];
  let running = false;
  let generation = 0; // change a chaque clear : un lot en cours abandonne ses mises a jour
  let seq = 0;
  const prefix = `${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  function ecrire() {
    if (!storage) return;
    try {
      const items = state.items.filter(estTermine);
      if (items.length === 0) storage.removeItem(STORAGE_KEY);
      else storage.setItem(STORAGE_KEY, JSON.stringify({ owner, items } satisfies Persisted));
    } catch {
      /* stockage plein ou indisponible : la liste reste en memoire */
    }
  }

  function planifier() {
    if (timer !== null) { clearTimer(timer); timer = null; }
    const fins = state.items.filter(estTermine).map((e) => e.finishedAt! + retention);
    if (fins.length === 0) return;
    const delai = Math.max(0, Math.min(...fins) - now());
    timer = setTimer(() => { timer = null; purgeExpired(); }, delai);
  }

  function set(patch: Partial<ImportState>) {
    state = { ...state, ...patch };
    ecrire();
    planifier();
    listeners.forEach((l) => l());
  }

  function purgeExpired() {
    const t = now();
    const gardes = state.items.filter((e) => !estTermine(e) || e.finishedAt! + retention > t);
    if (gardes.length !== state.items.length) set({ items: gardes });
    else planifier();
  }

  function charger() {
    if (!storage) return;
    try {
      const brut = storage.getItem(STORAGE_KEY);
      if (!brut) return;
      const data = JSON.parse(brut) as Partial<Persisted>;
      if (!data || data.owner !== owner || !Array.isArray(data.items)) { storage.removeItem(STORAGE_KEY); return; }
      const t = now();
      const items = data.items
        .map(nettoyer)
        .filter((e): e is ImportEntry => e !== null && e.finishedAt! + retention > t);
      state = { ...state, items };
      ecrire();
      planifier();
    } catch {
      try { storage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    }
  }

  function maj(id: string, patch: Partial<ImportEntry>) {
    set({ items: state.items.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  }

  // Un seul mecanisme de travail (drapeau `running`) pour les lots et la reconstruction manuelle : tout ce qui est
  // ajoute pendant qu'il tourne est repris avant de rendre la main, donc rien ne reste "queued" une fois `running` faux.
  async function travailler(reconstructionManuelle: boolean) {
    running = true;
    const gen = generation;
    set({ busy: true });

    if (reconstructionManuelle) {
      set({ progression: "Reconstruction des effectifs et du classement…" });
      let derive: string | null = state.derive;
      try {
        const d = await deps.rebuild(0);
        if (d) derive = `Reconstruit : ${d.joueurs} joueurs, ${d.classement} équipes.`;
      } catch (e) {
        derive = "Reconstruction impossible : " + (e as Error).message;
      }
      if (gen !== generation) return;
      set({ derive, progression: null });
    }

    while (queue.length > 0) {
      let nouveaux = 0, misAJour = 0, echecs = 0, fait = 0;
      set({ derive: null });
      while (queue.length > 0) {
        const total = fait + queue.length;
        const { id, file } = queue.shift()!;
        set({ progression: `Import ${fait + 1}/${total}…` });
        maj(id, { status: "parsing" });
        try {
          const res = await deps.importer(file);
          if (gen !== generation) return;
          if (res.reimport) misAJour++; else nouveaux++;
          maj(id, {
            status: "ok", matchId: res.matchId, resume: res.resume, reimport: res.reimport,
            avertissements: res.avertissements, finishedAt: now(),
          });
        } catch (err) {
          if (gen !== generation) return;
          echecs++;
          // ApiError : `message` est la raison donnee par l'API, son corps peut porter un `code` (voir LIBELLE_ECHEC).
          const e = err as { message?: string; code?: string; corps?: { code?: unknown } | null };
          const code = e?.code ?? (typeof e?.corps?.code === "string" ? e.corps.code : undefined);
          maj(id, { status: "error", error: e?.message ?? "Erreur d'import", code, finishedAt: now() });
        }
        fait++;
      }

      // Reconstruction unique des effectifs + classement, pilotee par le store : elle a lieu meme si la page est demontee.
      const bilan = `${fait} feuille(s) : ${nouveaux} nouvelle(s), ${misAJour} mise(s) à jour, ${echecs} échec(s).`;
      set({ progression: "Reconstruction des effectifs et du classement…" });
      let derive: string;
      try {
        const d = await deps.rebuild(nouveaux + misAJour);
        derive = d
          ? `${bilan} Effectifs et classement reconstruits (${d.joueurs} joueurs, ${d.classement} équipes).`
          : bilan;
      } catch (e) {
        derive = `${bilan} Les feuilles sont enregistrées, mais les effectifs et le classement ne sont pas à jour : ${(e as Error).message}.`;
      }
      if (gen !== generation) return;
      set({ derive, progression: null });
    }

    running = false;
    set({ progression: null, busy: false });
  }

  async function enqueue(files: File[]) {
    const pdfs = files.filter((f) => f.name.toLowerCase().endsWith(".pdf"));
    if (!pdfs.length) return;
    const ajouts = pdfs.map((f) => ({ id: `${prefix}-${seq++}`, file: f }));
    queue.push(...ajouts);
    set({
      items: [
        ...state.items,
        ...ajouts.map((a): ImportEntry => ({ id: a.id, name: a.file.name, size: a.file.size, status: "queued" })),
      ],
    });
    if (!running) await travailler(false);
  }

  async function rebuildNow() {
    if (running) return;
    await travailler(true);
  }

  function clear() {
    generation++;
    queue = [];
    running = false;
    state = { items: [], busy: false, progression: null, derive: null };
    if (storage) { try { storage.removeItem(STORAGE_KEY); } catch { /* ignore */ } }
    planifier();
    listeners.forEach((l) => l());
  }

  function setOwner(next: string | null) {
    if (next === owner) return;
    owner = next;
    clear();
  }

  charger();

  return {
    getState: () => state,
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
    enqueue,
    rebuildNow,
    purgeExpired,
    setOwner,
    clear,
    dispose() {
      if (timer !== null) { clearTimer(timer); timer = null; }
      listeners.clear();
    },
  };
}
