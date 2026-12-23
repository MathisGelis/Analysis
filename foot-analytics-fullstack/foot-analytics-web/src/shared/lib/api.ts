// src/shared/lib/api.ts
//
// Client d'acces au backend NestJS (foot-analytics-api), construit sur openapi-fetch et sur les types generes depuis le
// contrat OpenAPI (api-schema.ts, `npm run api:generate`).
// - Dans le navigateur : tout passe par le relais /api/backend du serveur Next (meme origine), qui ajoute le jeton
//   d'acces du cookie HttpOnly (voir middleware.ts). Le navigateur ne connait ni le jeton ni l'adresse de l'API.
// - Cote serveur (Server Components) : appel direct de l'API (API_URL, a defaut NEXT_PUBLIC_API_URL), avec le jeton
//   lu dans le cookie.
// - Chaque lecture a un repli ("fallback") sur les donnees locales de demo
//   pour que l'app reste affichable meme si le backend n'est pas demarre.
// - Les mutations (POST/PATCH/DELETE) requierent le backend.

import createClient from "openapi-fetch";

import {
  CLUBS as DEMO_CLUBS,
  JOUEURS as DEMO_JOUEURS,
  ALL_MATCHS as DEMO_MATCHS,
  MATCH_FMI as DEMO_MATCH_FMI,
  RAPPORT_NEUVILLE as DEMO_RAPPORT,
  CLASSEMENT_POULE_C as DEMO_CLASSEMENT,
} from "@/shared/data/demo";
import type { DynamiquePoule } from "@/features/analyse/lib/analyse-types";
import type { RapportPrematch } from "@/features/prematch/lib/prematch-types";
import { nomFichier, type PageExport } from "@/features/prematch/lib/export-pptx";
import type { SituationClub } from "@/features/analyse/lib/situation-types";
import type { PlanContreRealise } from "@/features/tactique/lib/plan-realise-types";
import type { FicheCoach } from "@/features/coachs/lib/fiche-coach-types";
import type { EntrainementDetail, EntrainementResume, EtatIa, ModeleListe, PlanningIa } from "@/features/ia/lib/ia-types";
import type { PageJournal } from "@/features/audit/lib/journal";
import { reconstruire, type EtatReconstruction } from "@/features/fmi/lib/reconstruction";
import type { RapportFff } from "@/features/calendrier/lib/calendrier-fff";
import type { TableauFairPlay } from "@/features/classement/lib/fair-play";
import type { EnregistrerExercice, Exercice, ReferentielExercices } from "@/features/exercices/lib/exercice-types";
import type { SeancePlanifiee } from "@/features/exercices/lib/semaine";
import type { EtatApresMatch, BilanMatch, NoteJoueur } from "@/features/apres-match/lib/apres-types";
import type { EtatObservations, ValeursSection } from "@/features/apres-match/lib/observations";
import type { Lieu, ReponseAdversaire, ReponseCroisements, ReponseJeu, ResumeMatch } from "@/features/analyse-jeu/lib/jeu-types";
import type { ReponseDataHub, ReponseStatsJoueur } from "@/features/analyse-jeu/lib/data-hub-types";
import type { EtatAccueil } from "@/features/accueil/lib/accueil";
import type { BilanMiTemps } from "@/features/direct/lib/bilan-types";
import type { ActionChrono, EtatDirect, EvenementDirect, InvitationCreee, InvitationVue, SaisieEvenement } from "@/features/direct/lib/direct-types";
import type { CriteresApi, OptionsRecherche, ReponseRecherche } from "@/features/recherche-joueurs/lib/recherche-joueurs";

import type { paths } from "./api-schema";
import type {
  Club, ClassementPredit, HistoriqueSaison, Joueur, LigneClassement, Match, MatchJoue, RapportScouting, TactiquePlan,
} from "./types";

const RELAIS = "/api/backend";
const estServeur = () => typeof window === "undefined";

/**
 * Les « erreurs » par lesquelles Next interrompt un rendu pour le passer en dynamique (lecture des cookies, fetch sans cache) ou
 * pour rediriger : ce ne sont pas des pannes, et les avaler (repli sur des donnees de demo) ne sert a rien. On les relance.
 */
export function estSignalNext(e: unknown): boolean {
  const o = e as { digest?: unknown; code?: unknown } | null;
  const digest = typeof o?.digest === "string" ? o.digest : "";
  return digest === "DYNAMIC_SERVER_USAGE" || digest === "BAILOUT_TO_CLIENT_SIDE_RENDERING" || digest.startsWith("NEXT_")
    || o?.code === "NEXT_STATIC_GEN_BAILOUT";
}

type Json = Record<string, any>;

/** La raison donnee par l'API dans le corps d'une erreur Nest ({ message: "..." } ou { message: ["...", "..."] }), sinon "". */
function raisonApi(corps: any): string {
  const m = corps?.message;
  return Array.isArray(m) ? m.join(" ; ") : typeof m === "string" ? m : "";
}

/**
 * Erreur HTTP de l'API. `corps` contient le JSON renvoye par Nest quand il y
 * en a un (ex. { code: "BLESSURE_CHEVAUCHANTE", conflits: [...] } sur un 409),
 * pour que l'UI puisse reagir autrement que par un message generique.
 *
 * Le `message` est la RAISON donnee par l'API ("Ce match ne concerne pas ton club.") : tout ecran qui affiche
 * `e.message` explique donc un refus au lieu d'un "API 403 sur /matchs/..." muet. Faute de raison, le message
 * technique reste (statut + chemin, aussi disponibles en `statut` et `chemin`).
 */
export class ApiError extends Error {
  constructor(
    readonly statut: number,
    readonly chemin: string,
    readonly corps: any = null,
  ) {
    super(raisonApi(corps) || `API ${statut} sur ${chemin}`);
    this.name = "ApiError";
  }
}

/**
 * Message a montrer a l'utilisateur pour une erreur d'appel : la raison donnee par l'API (ex. "Ce match est deja
 * programme a cette date") quand il y en a une, sinon le message technique.
 */
export function messageApi(e: unknown, defaut = "Erreur"): string {
  if (e instanceof ApiError) {
    const texte = raisonApi(e.corps);
    if (texte) return texte;
  }
  return (e as Error)?.message || defaut;
}

/**
 * Cote serveur : URL de l'API et en-tete d'authentification (jeton d'acces du cookie HttpOnly, deja rafraichi par le
 * middleware). Cote navigateur : le relais, sans en-tete (le cookie suit tout seul, le relais ajoute le jeton).
 */
async function cibleEtEntetes(): Promise<{ base: string; entetes: Record<string, string> }> {
  if (!estServeur()) return { base: RELAIS, entetes: {} };
  try {
    const { cookies } = await import("next/headers");
    const { COOKIE_ACCES, urlApi } = await import("@/features/auth/lib/session-serveur");
    const token = (await cookies()).get(COOKIE_ACCES)?.value;
    return { base: urlApi(), entetes: token ? { Authorization: `Bearer ${token}` } : {} };
  } catch (e) {
    if (estSignalNext(e)) throw e;
    // Hors contexte de requete (build) : pas de session.
    const { urlApi } = await import("@/features/auth/lib/session-serveur");
    return { base: urlApi(), entetes: {} };
  }
}

/** Navigateur : session perdue (revoquee, expiree) -> ecran de connexion, en revenant ensuite a la page courante. */
function versConnexion(): void {
  const ici = window.location.pathname + window.location.search;
  if (window.location.pathname === "/login") return;
  window.location.href = `/login?from=${encodeURIComponent(ici)}`;
}

/* ------------------- Transport : openapi-fetch + types generes ------------------- */

type Methode = "get" | "post" | "put" | "patch" | "delete";

/** Parametres de chemin et de requete d'une operation du contrat (api-schema.ts, genere depuis openapi.json). */
type Params<P extends keyof paths, M extends keyof paths[P]> = paths[P][M] extends { parameters: infer X }
  ? { path?: X extends { path: infer A } ? A : never; query?: X extends { query?: infer Q } ? NonNullable<Q> : never }
  : never;

/** Une operation du contrat : methode + chemin (verifies a la compilation contre `paths`) + parametres. */
interface Route {
  methode: Methode;
  /** Gabarit du contrat, ex. "/clubs/{id}". */
  gabarit: string;
  path: Record<string, unknown>;
  query: Record<string, unknown>;
  /** Chemin concret avec sa requete (messages d'erreur, journaux). */
  chemin: string;
}

/** Filtre de portee des analyses du jeu : les valeurs vides sont omises de la requete. */
const queryJeu = (p: { equipeId?: string; saisonId?: string; lieu: string; derniers: number | null }) => ({
  equipeId: p.equipeId || undefined, saisonId: p.saisonId || undefined, lieu: p.lieu, derniers: p.derniers ? String(p.derniers) : undefined,
});

const vide = (v: unknown) => v === undefined || v === null || v === "";

function route<P extends keyof paths & string, M extends Methode & keyof paths[P]>(
  methode: M, gabarit: P, params?: Params<P, M>,
): Route {
  const p = params as { path?: Record<string, unknown>; query?: Record<string, unknown> } | undefined;
  const path = p?.path ?? {};
  const query = Object.fromEntries(Object.entries(p?.query ?? {}).filter(([, v]) => !vide(v)));
  const qs = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString();
  const concret = gabarit.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(String(path[k])));
  return { methode, gabarit, path, query, chemin: qs ? `${concret}?${qs}` : concret };
}

const client = createClient<paths>();

// Cle = adresse ET en-tetes de l'appelant : la fonction memorisee est creee une seule fois, elle ne doit jamais garder les
// en-tetes (donc le jeton) de la premiere requete qui l'a creee.
let lectureMemo: ((url: string, entetes: string) => Promise<{ statut: number; texte: string }>) | null = null;

/** Reponse brute d'un appel (le corps n'est pas lu) + texte du corps d'erreur quand le statut n'est pas 2xx. */
async function appelBrut(r: Route, body?: unknown, sansMemo = false): Promise<{ response: Response; texteErreur: string }> {
  const estFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const { base, entetes } = await cibleEtEntetes();
  let texteErreur = "";

  // Transport de l'appel : cache desactive, 401 -> connexion (navigateur), et cote serveur une lecture n'est faite qu'UNE fois
  // par requete de page (React.cache : propre a chaque requete, jamais partage entre comptes ni d'une requete a la suivante).
  const transport = async (rq: Request): Promise<Response> => {
    if (!sansMemo && estServeur() && rq.method === "GET") {
      if (!lectureMemo) {
        const { cache } = await import("react");
        lectureMemo = cache(async (url: string, entetes: string) => {
          const rep = await fetch(url, { cache: "no-store", headers: JSON.parse(entetes) as Record<string, string> });
          return { statut: rep.status, texte: await rep.text() };
        });
      }
      const { statut, texte } = await lectureMemo(rq.url, JSON.stringify(Object.fromEntries(rq.headers)));
      if (statut < 200 || statut > 299) texteErreur = texte;
      // Chaque appelant recoit sa propre Response.
      return new Response(statut === 204 || statut === 205 ? null : texte, { status: statut });
    }
    const res = await fetch(rq, { cache: "no-store" });
    if (!res.ok) texteErreur = await res.clone().text().catch(() => "");
    if (res.status === 401 && !estServeur()) versConnexion();
    return res;
  };

  // Methode et chemin verifies contre `paths` par route() ; openapi-fetch ne sait pas les relier ici.
  const { response } = await (client.request as (m: string, u: string, o: unknown) => Promise<{ response: Response }>)(
    r.methode.toUpperCase(), r.gabarit, {
      baseUrl: base,
      fetch: transport,
      parseAs: "stream",
      params: { path: r.path, query: r.query },
      headers: { ...entetes, ...(estFormData ? { "Content-Type": null } : {}) },
      ...(body === undefined ? {} : { body, ...(estFormData ? { bodySerializer: (b: unknown) => b } : {}) }),
    },
  );
  return { response, texteErreur };
}

/**
 * Lit le corps d'une reponse OK. Gere les cas sans JSON :
 *  - 204 (delete, no-content) -> undefined
 *  - corps vide (Nest qui renvoie `null` directement) -> `vide` (null par defaut)
 */
async function parseJson<T>(res: Response, vide: T | null = null): Promise<T> {
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text || !text.trim()) return vide as T;
  return JSON.parse(text) as T;
}

const jsonOuNull = (t: string): any => { try { return JSON.parse(t); } catch { return null; } };

/**
 * Appel d'une operation du contrat. `T` : type de retour ecrit a la main (les 43 operations a schema libre n'ont pas de type
 * genere exploitable ; pour les autres on garde les types existants pour ne rien changer chez les appelants).
 */
async function req<T>(
  r: Route,
  opts: { body?: unknown; fallback?: T; introuvable?: boolean } = {},
): Promise<T> {
  // `introuvable` : un 404 de l'API (identifiant inconnu) rend `undefined` au lieu de lever l'erreur : la page appelle alors
  // notFound() et affiche sa page « introuvable », au lieu de l'ecran d'erreur generique.
  const { fallback, introuvable, body } = opts;
  const chemin = r.chemin;
  const lecture = r.methode === "get";
  try {
    // Une lecture qui echoue pour une raison passagere (API qui se reveille, redemarrage, coupure reseau, limite de debit)
    // est retentee quelques fois avant d'abandonner : un seul raté ne doit ni vider la page ni afficher l'ecran d'erreur.
    // Les reprises contournent la memoisation de la requete de page (sinon elles reliraient la meme reponse en echec).
    // Jamais pour une ecriture : la rejouer pourrait l'appliquer deux fois.
    for (let essai = 0; ; essai++) {
      try {
        const { response: res, texteErreur } = await appelBrut(r, body, essai > 0);
        if (!res.ok) throw new ApiError(res.status, chemin, jsonOuNull(texteErreur));
        return await parseJson<T>(res, fallback !== undefined ? fallback : null);
      } catch (e) {
        if (estSignalNext(e)) throw e;
        if (!lecture || !estPassager(e) || essai >= PAUSES_REPRISE_MS.length) throw e;
        await new Promise((fin) => setTimeout(fin, PAUSES_REPRISE_MS[essai]));
      }
    }
  } catch (e) {
    if (estSignalNext(e)) throw e;
    if (fallback !== undefined && repliAutorise(e)) {
      if (typeof console !== "undefined") {
        console.warn(`[api] repli demo pour ${r.gabarit} :`, (e as Error).message);
      }
      return fallback;
    }
    if (introuvable && e instanceof ApiError && e.statut === 404) return undefined as T;
    throw e;
  }
}

/** Pauses (ms) avant chaque reprise d'une lecture en echec passager : 3 reprises, environ 3 s au total. */
const PAUSES_REPRISE_MS = [300, 900, 1800];

/**
 * Echec passager : coupure reseau, corps tronque, ou statut qui dit « reessaie » (408, 429, 502, 503, 504). Pas les refus
 * deterministes (400, 401, 403, 404, 409, 500 : les rejouer donne la meme reponse).
 */
function estPassager(e: unknown): boolean {
  if (e instanceof ApiError) return [408, 429, 502, 503, 504].includes(e.statut);
  return e instanceof Error;
}

/**
 * Le repli sur les donnees de demo / vides sert a developper sans backend. En production, il masquait les pannes passageres
 * en « aucune donnee » alors qu'elles existent : un echec passager ou une session perdue leve donc l'erreur (ecran d'erreur
 * avec « Reessayer ») ; seuls les refus deterministes (403, 404...) gardent leur repli.
 */
function repliAutorise(e: unknown): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return e instanceof ApiError && e.statut !== 401 && !estPassager(e) && e.statut < 500;
}

/** Appel d'une route de session du serveur Next (/api/session/...) : erreur detaillee comme pour l'API. */
async function session<T>(chemin: string, corps?: unknown): Promise<T> {
  const res = await fetch(chemin, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, chemin, json);
  return json as T;
}

/**
 * L'erreur d'un refus de l'API a partir du texte brut de son corps : un ApiError dont le message est la RAISON donnee par
 * l'API (jamais le JSON brut, ni le statut), le corps decode restant disponible (`corps.code`, `corps.conflits`...).
 */
export const erreurApi = (statut: number, chemin: string, texteErreur: string): ApiError =>
  new ApiError(statut, chemin, jsonOuNull(texteErreur));

/** Upload multipart : le refus du backend devient un ApiError (raison lisible, statut et corps conserves). */
async function uploadApi<T>(r: Route, fd: FormData): Promise<T> {
  const { response: res, texteErreur } = await appelBrut(r, fd);
  if (!res.ok) throw erreurApi(res.status, r.chemin, texteErreur);
  return res.json() as Promise<T>;
}

/* ----------------------------- LECTURES ---------------------------------- */

/** Filtre de portee (equipe, saison) : les valeurs vides sont omises de la requete. */
const portee2 = (p: { equipeId?: string | null; saisonId?: string | null }) =>
  ({ equipeId: p.equipeId || undefined, saisonId: p.saisonId || undefined });

/** Une ligne du registre des demandes de droits (aucun nom, aucun texte libre). */
export interface DemandeDroitLigne {
  id: string; reference: string; type: string; objet: string; cibleId: string | null; categorie: string | null;
  origine: string; statut: string; recueLe: string; echeance: string; traiteeLe: string | null; enRetard: boolean;
}

export const api = {
  // Clubs
  clubs: () => req<Club[]>(route("get", "/clubs"), { fallback: DEMO_CLUBS }),
  /** Cree un club (un adversaire absent de la base). */
  createClub: (body: { nom: string; ville?: string }) =>
    req<Club>(route("post", "/clubs"), { body }),
  club: (id: string) =>
    req<Club | undefined>(route("get", "/clubs/{id}", { path: { id } }), {
      fallback: DEMO_CLUBS.find((c) => c.id === id),
      introuvable: true,
    }),

  // Equipes : voir la version enrichie plus bas (filtres saison + clubId).

  // Joueurs
  joueurs: (clubId?: string) =>
    req<Joueur[]>(route("get", "/joueurs", { query: { clubId } }), {
      fallback: clubId
        ? DEMO_JOUEURS.filter((j) => j.clubId === clubId)
        : DEMO_JOUEURS,
    }),
  joueur: (id: string) =>
    req<Joueur | undefined>(route("get", "/joueurs/{id}", { path: { id } }), {
      fallback: DEMO_JOUEURS.find((j) => j.id === id),
      introuvable: true,
    }),

  /** Frequence des numeros de maillot portes par un joueur :
   *  { "6": 3, "8": 5 } -> 3 fois le 6 et 5 fois le 8. */
  joueurNumeros: (id: string) =>
    req<Record<string, number>>(route("get", "/joueurs/{id}/numeros", { path: { id } }), { fallback: {} }),

  /** Parcours du joueur par saison, avec ses stats (buts, passes, cartons...)
   *  par equipe et en total de saison. */
  joueurHistorique: (id: string) =>
    req<HistoriqueSaison[]>(route("get", "/joueurs/{id}/historique", { path: { id } }), { fallback: [] }),

  /** Derniers matchs joues (feuille personnelle), restreints a une saison. */
  joueurMatchs: (id: string, saisonId?: string | null, limite = 8) =>
    req<MatchJoue[]>(
      route("get", "/joueurs/{id}/matchs", { path: { id }, query: { limite: String(limite), saisonId: saisonId || undefined } }),
      { fallback: [] },
    ),

  // Matchs
  matchs: (clubId?: string) =>
    req<Match[]>(route("get", "/matchs", { query: { clubId } }), {
      fallback: DEMO_MATCHS,
    }),
  match: (id: string) =>
    req<Match | undefined>(route("get", "/matchs/{id}", { path: { id } }), {
      fallback: id === "m-fmi" ? DEMO_MATCH_FMI : DEMO_MATCHS.find((m) => m.id === id),
      introuvable: true,
    }),

  // Scouting
  /** Rapports de scouting, restreints a une saison quand `saisonId` est donne
   *  (un rapport est un document date : il appartient a la saison de sa date). */
  rapports: (clubId?: string, saisonId?: string | null) =>
    req<RapportScouting[]>(route("get", "/scouting", { query: { clubId, saisonId: saisonId || undefined } }), {
      fallback: saisonId ? [] : [DEMO_RAPPORT],
    }),
  // Un club sans rapport renvoie un 404 -> on traite ca comme "pas de
  // rapport" (null), surtout pas comme une erreur qui casse la page club.
  rapportClub: (clubId: string, saisonId?: string | null) =>
    req<RapportScouting | null>(
      route("get", "/scouting/club/{clubId}", { path: { clubId }, query: { saisonId: saisonId || undefined } }), {
        fallback: clubId === "neuv" && !saisonId ? (DEMO_RAPPORT as any) : (null as any),
      }),

  // Classement
  classement: () =>
    req<LigneClassement[]>(route("get", "/classement"), { fallback: DEMO_CLASSEMENT }),

  // Entrainements
  entrainements: (equipeId?: string) =>
    req<any[]>(route("get", "/entrainements", { query: { equipeId } }), {
      fallback: [],
    }),

  // Blessures
  blessures: (joueurId?: string) =>
    req<any[]>(route("get", "/blessures", { query: { joueurId } }), {
      fallback: [],
    }),

  // Stats agregees
  bilan: (clubId: string, portee: { equipeId?: string | null; saisonId?: string | null } = {}) =>
    req<any>(route("get", "/stats/bilan/{clubId}", { path: { clubId }, query: portee2(portee) }), { fallback: null }),

  /* ----------------------------- MUTATIONS ------------------------------- */
  // (necessitent le backend ; pas de fallback)

  updateJoueur: (id: string, body: Json) =>
    req<Joueur>(route("patch", "/joueurs/{id}", { path: { id } }), { body }),
  createJoueur: (body: Json) =>
    req<Joueur>(route("post", "/joueurs"), { body }),
  /** Buts / passes saisis a la main pour CETTE equipe (donc cette saison) ;
   *  `null` efface la saisie et revient au calcul depuis les feuilles. */
  definirStatEquipe: (joueurId: string, equipeId: string,
    body: { buts?: number | null; passesDecisives?: number | null }) =>
    req<any>(route("put", "/joueurs/{id}/stats-equipe/{equipeId}", { path: { id: joueurId, equipeId } }), { body }),
  deleteJoueur: (id: string) =>
    req<{ ok: boolean }>(route("delete", "/joueurs/{id}", { path: { id } })),

  createEntrainement: (body: Json) =>
    req<any>(route("post", "/entrainements"), { body }),
  updateEntrainement: (id: string, body: Json) =>
    req<any>(route("patch", "/entrainements/{id}", { path: { id } }), { body }),
  deleteEntrainement: (id: string) =>
    req<any>(route("delete", "/entrainements/{id}", { path: { id } })),

  createBlessure: (body: Json) =>
    req<any>(route("post", "/blessures"), { body }),
  updateBlessure: (id: string, body: Json) =>
    req<any>(route("patch", "/blessures/{id}", { path: { id } }), { body }),
  deleteBlessure: (id: string) =>
    req<any>(route("delete", "/blessures/{id}", { path: { id } })),

  updateMatch: (id: string, body: Json) =>
    req<Match>(route("patch", "/matchs/{id}", { path: { id } }), { body }),
  /** Saisir les systemes de jeu d'un match ("" efface) : ouvert a tous pour un dispositif vide, voir `Match.droits`. */
  updateDispositifs: (id: string, body: { formationDom?: string; formationExt?: string }) =>
    req<Match>(route("patch", "/matchs/{id}/dispositifs", { path: { id } }), { body }),
  createMatch: (body: Json) =>
    req<Match>(route("post", "/matchs"), { body }),

  updateRapport: (id: string, body: Json) =>
    req<RapportScouting>(route("patch", "/scouting/{id}", { path: { id } }), { body }),

  // Import FMI (upload multipart). On n'envoie pas de Content-Type :
  // le navigateur fixe la boundary multipart lui-meme.
  // recompute=false : on n'effectue pas la reconstruction effectifs/classement
  // a chaque fichier (utile en lot, on appelle rebuildDerivation() a la fin).
  importFmi: (file: File, recompute = true) => {
    const fd = new FormData();
    fd.append("file", file);
    return uploadApi<any>(route("post", "/fmi/import", { query: recompute ? {} : { recompute: "false" } }), fd);
  },

  // Calendrier FFF d'une equipe : adresse du fichier .ics (myFFF), synchronisation, ou fichier depose a la main.
  definirCalendrierFff: (equipeId: string, url: string | null) =>
    req<{ calendrierUrl: string | null; calendrierSynchroLe: string | null }>(
      route("put", "/calendrier-fff/equipes/{equipeId}/adresse", { path: { equipeId } }), { body: { url } }),
  synchroniserCalendrierFff: (equipeId: string) =>
    req<RapportFff>(route("post", "/calendrier-fff/equipes/{equipeId}/synchroniser", { path: { equipeId } })),
  importerCalendrierFff: (equipeId: string, fichier: File) => {
    const fd = new FormData();
    fd.append("file", fichier);
    return req<RapportFff>(route("post", "/calendrier-fff/equipes/{equipeId}/importer", { path: { equipeId } }), { body: fd });
  },

  // Fair-play points of the league of a team, counted by hand by the club's staff.
  fairPlay: (equipeId: string) =>
    req<TableauFairPlay>(route("get", "/fair-play/equipes/{equipeId}", { path: { equipeId } })),
  enregistrerFairPlay: (equipeId: string, lignes: { equipeId: string; sanctions: number[] }[]) =>
    req<TableauFairPlay>(route("put", "/fair-play/equipes/{equipeId}", { path: { equipeId } }), { body: { lignes } }),

  // Bibliotheque d'exercices : exemples fournis + exercices partages par les coachs du club.
  referentielExercices: () => req<ReferentielExercices>(route("get", "/exercices/referentiel")),
  exercices: () => req<Exercice[]>(route("get", "/exercices")),
  exercice: (id: string) => req<Exercice | undefined>(route("get", "/exercices/{id}", { path: { id } }), { introuvable: true }),
  creerExercice: (body: EnregistrerExercice) => req<Exercice>(route("post", "/exercices"), { body }),
  modifierExercice: (id: string, body: EnregistrerExercice) => req<Exercice>(route("patch", "/exercices/{id}", { path: { id } }), { body }),
  supprimerExercice: (id: string) => req<{ ok: boolean }>(route("delete", "/exercices/{id}", { path: { id } })),
  dupliquerExercice: (id: string) => req<Exercice>(route("post", "/exercices/{id}/dupliquer", { path: { id } })),

  // Seances planifiees : des exercices de la bibliotheque poses sur un jour, prives a l'equipe.
  seancesPlanifiees: (equipeId: string, du: string, au: string) =>
    req<SeancePlanifiee[]>(route("get", "/planning-seances", { query: { equipeId, du, au } })),
  planifierSeance: (body: { equipeId: string; date: string; heure: string; dureePrevueMin: number; objectif?: string; blocs: { exerciceId: string }[]; simultane?: boolean }) =>
    req<SeancePlanifiee>(route("post", "/planning-seances"), { body }),
  modifierSeancePlanifiee: (id: string, body: { heure?: string; dureePrevueMin?: number; objectif?: string; blocs?: { exerciceId: string }[]; simultane?: boolean }) =>
    req<SeancePlanifiee>(route("patch", "/planning-seances/{id}", { path: { id } }), { body }),
  supprimerSeancePlanifiee: (id: string) => req<{ ok: boolean }>(route("delete", "/planning-seances/{id}", { path: { id } })),

  // Reconstruit effectifs (tous clubs) + classement, en tache de fond suivie jusqu'a la fin (voir
  // features/fmi/lib/reconstruction.ts : une requete de plus de 2 minutes serait coupee par le relais Vercel).
  rebuildDerivation: () => reconstruire({
    lancer: () => req<EtatReconstruction>(route("post", "/derivation/rebuild/tache")),
    lire: (id) => req<EtatReconstruction>(route("get", "/derivation/rebuild/tache/{id}", { path: { id } })),
  }),

  /* ---- Arbitres ---- */
  arbitres: () => req<any[]>(route("get", "/arbitres"), { fallback: [] }),
  arbitre: (id: string) => req<any>(route("get", "/arbitres/{id}", { path: { id } }), { fallback: null }),
  arbitresForMatch: (matchId: string) =>
    req<any[]>(route("get", "/arbitres/match/{matchId}", { path: { matchId } }), { fallback: [] }),
  createArbitre: (body: Json) =>
    req<any>(route("post", "/arbitres"), { body }),
  linkArbitre: (body: Json) =>
    req<any>(route("post", "/arbitres/link"), { body }),
  updateArbitreLink: (linkId: string, body: Json) =>
    req<any>(route("patch", "/arbitres/link/{id}", { path: { id: linkId } }), { body }),
  deleteArbitreLink: (linkId: string) =>
    req<any>(route("delete", "/arbitres/link/{id}", { path: { id: linkId } })),

  // Suppression de match (CRUD complet expose)
  deleteMatch: (id: string) =>
    req<{ ok: boolean }>(route("delete", "/matchs/{id}", { path: { id } })),

  /* ---- Encadrement (coachs) d'un match ---- */
  coachsForMatch: (matchId: string) =>
    req<any[]>(route("get", "/coachs/match/{matchId}", { path: { matchId } }), { fallback: [] }),
  /** Recherche d'entraineurs par nom (tous clubs) ; le club renvoye est le plus recent. */
  coachs: (q: string) => req<{ id: string; nom: string; prenom?: string | null; clubId?: string | null }[]>(
    route("post", "/coachs/recherche"), { body: { q }, fallback: [] }),
  /** Fiche d'un entraineur : bilan (sur une saison, sinon toute la carriere), par saison, parcours, matchs. */
  ficheCoach: (id: string, saisonId?: string | null) =>
    req<FicheCoach | null>(
      route("get", "/coachs/{id}/fiche", { path: { id }, query: { saisonId: saisonId || undefined } }), { fallback: null }),

  /* ---- Analyse equipe ---- */
  /** Rapport d'analyse d'un club, restreint a une equipe (donc une saison) ou a une saison. */
  analyseClub: (clubId: string, portee: { equipeId?: string | null; saisonId?: string | null } = {}) =>
    req<any>(route("get", "/analyse/club/{clubId}", { path: { clubId }, query: portee2(portee) }), { fallback: null }),
  /** Dynamique de toutes les equipes du championnat de l'equipe donnee (forme, series, sens). */
  dynamiquePoule: (equipeId: string) =>
    req<DynamiquePoule | null>(route("get", "/analyse/poule", { query: { equipeId } }), { fallback: null }),

  /** Dispositif joue (d'apres les matchs renseignes) et dernier onze d'un club, ou d'une de ses equipes. */
  situationClub: (clubId: string, portee: { equipeId?: string | null; saisonId?: string | null } = {}) =>
    req<SituationClub | null>(
      route("get", "/analyse/club/{clubId}/situation", { path: { clubId }, query: portee2(portee) }), { fallback: null }),

  /** Rapport pre-match : mon equipe contre un club adverse (match optionnel, sinon le prochain programme). */
  prematch: (equipeId: string, adversaireId: string, matchId?: string | null) =>
    req<RapportPrematch | null>(
      route("get", "/analyse/prematch", { query: { equipeId, adversaireId, matchId: matchId || undefined } }), { fallback: null }),

  /** Les pages du rapport d'avant-match en PowerPoint (pour proposer le choix) ; vide si l'API ne repond pas. */
  pagesPrematch: () => req<PageExport[]>(route("get", "/analyse/prematch/pages"), { fallback: [] }),

  /** Rapport pre-match en PowerPoint (`.pptx`), limite aux pages `pages` : le fichier et le nom que propose le serveur. */
  // Classement final predit du championnat d'une equipe (simulation de la fin de saison).
  classementPredit: (equipeId: string) =>
    req<ClassementPredit | null>(route("get", "/classement/predit/{equipeId}", { path: { equipeId } })),

  // Planning de l'equipe (jours d'entrainement recurrents, evenements « autre ») : garde par le serveur, le meme sur tous les appareils.
  planningEquipe: (equipeId: string) =>
    req<{ planning: { jours: number[]; heure: string } | null; autres: { id: string; date: string; heure?: string; titre: string; description?: string }[] }>(
      route("get", "/planning-equipe/{equipeId}", { path: { equipeId } })),
  enregistrerPlanning: (equipeId: string, p: { jours: number[]; heure: string }) =>
    req<{ jours: number[]; heure: string }>(route("put", "/planning-equipe/{equipeId}/planning", { path: { equipeId } }), { body: p }),
  enregistrerAutre: (equipeId: string, e: { id: string; date: string; heure?: string; titre: string; description?: string }) => {
    const { id, ...corps } = e;
    return req<unknown>(route("put", "/planning-equipe/{equipeId}/autres/{id}", { path: { equipeId, id } }), { body: corps });
  },
  supprimerAutre: (equipeId: string, id: string) =>
    req<void>(route("delete", "/planning-equipe/{equipeId}/autres/{id}", { path: { equipeId, id } })),

  // Direct d'un match : l'ecran entier en une lecture, le chrono, les evenements (idempotents : l'identifiant est celui de l'appareil).
  direct: (matchId: string) => req<EtatDirect>(route("get", "/direct/matchs/{matchId}", { path: { matchId } })),
  directChrono: (matchId: string, action: ActionChrono, minute?: number) =>
    req<EtatDirect>(route("post", "/direct/matchs/{matchId}/chrono", { path: { matchId } }),
      { body: { action, ...(minute === undefined ? {} : { minute }) } }),
  directEnregistrer: (matchId: string, e: SaisieEvenement) => {
    const { id, ...corps } = e;
    return req<EvenementDirect>(route("put", "/direct/matchs/{matchId}/evenements/{id}", { path: { matchId, id } }), { body: corps });
  },
  directSupprimer: (matchId: string, id: string) =>
    req<void>(route("delete", "/direct/matchs/{matchId}/evenements/{id}", { path: { matchId, id } })),
  directInviter: (matchId: string, corps: { libelle: string; peutChrono: boolean; dureeHeures: number }) =>
    req<InvitationCreee>(route("post", "/direct/matchs/{matchId}/invitations", { path: { matchId } }), { body: corps }),
  directInvitations: (matchId: string) =>
    req<InvitationVue[]>(route("get", "/direct/matchs/{matchId}/invitations", { path: { matchId } })),
  directRevoquer: (matchId: string, id: string) =>
    req<InvitationVue>(route("delete", "/direct/matchs/{matchId}/invitations/{id}", { path: { matchId, id } })),
  directCloturer: (matchId: string) => req<EtatDirect>(route("post", "/direct/matchs/{matchId}/cloture", { path: { matchId } })),
  directRouvrir: (matchId: string) => req<EtatDirect>(route("post", "/direct/matchs/{matchId}/reouverture", { path: { matchId } })),

  // Analyse du jeu saisi en direct.
  jeuEquipe: (clubId: string, p: { equipeId?: string; saisonId?: string; lieu: Lieu; derniers: number | null }) =>
    req<ReponseJeu>(route("get", "/analyse-jeu/club/{clubId}/jeu", { path: { clubId }, query: queryJeu(p) })),
  croisementsJeu: (clubId: string, p: { equipeId?: string; saisonId?: string; lieu: Lieu; derniers: number | null }) =>
    req<ReponseCroisements>(route("get", "/analyse-jeu/club/{clubId}/croisements", { path: { clubId }, query: queryJeu(p) })),
  jeuAdversaire: (equipeId: string, adversaireId: string) =>
    req<ReponseAdversaire>(route("get", "/analyse-jeu/adversaire", { query: { equipeId, adversaireId } })),
  resumeMatch: (matchId: string) => req<ResumeMatch>(route("get", "/analyse-jeu/matchs/{matchId}/resume", { path: { matchId } })),
  /** Le bilan de la premiere periode, pour la mi-temps (chiffres, ou l'on concede, joueurs a suivre, pistes). */
  bilanMiTemps: (matchId: string) => req<BilanMiTemps>(route("get", "/analyse-jeu/matchs/{matchId}/mi-temps", { path: { matchId } })),
  /** Le Data Hub de mon equipe (resultats, attaque, defense, coups de pied arretes, discipline, joueurs, tendance). */
  dataHub: (clubId: string, p: { equipeId?: string; saisonId?: string; lieu: Lieu; derniers: number | null }) =>
    req<ReponseDataHub>(route("get", "/analyse-jeu/club/{clubId}/data-hub", {
      path: { clubId }, query: { ...queryJeu(p), lieu: p.lieu !== "tous" ? p.lieu : undefined },
    })),
  /** Les stats d'un joueur de mon club d'apres le jeu saisi en direct. */
  statsJoueurDirect: (joueurId: string, saisonId?: string | null) =>
    req<ReponseStatsJoueur>(route("get", "/analyse-jeu/joueurs/{joueurId}/stats", { path: { joueurId }, query: { saisonId: saisonId || undefined } })),

  // Apres-match : notes des joueurs, observations de l'adversaire, bilan.
  apresMatch: (matchId: string) => req<EtatApresMatch>(route("get", "/apres-match/matchs/{matchId}", { path: { matchId } })),
  apresMatchNoter: (matchId: string, joueurId: string, corps: { note?: number | null; commentaire?: string | null }) =>
    req<NoteJoueur>(route("put", "/apres-match/matchs/{matchId}/joueurs/{joueurId}", { path: { matchId, joueurId } }), { body: corps }),
  apresMatchAdversaire: (matchId: string) =>
    req<EtatObservations>(route("get", "/apres-match/matchs/{matchId}/adversaire", { path: { matchId } })),
  apresMatchObserver: (matchId: string, section: string, valeurs: ValeursSection) =>
    req<{ section: string; valeurs: ValeursSection; avancement: { sections: number; total: number } }>(
      route("put", "/apres-match/matchs/{matchId}/adversaire/{section}", { path: { matchId, section } }), { body: valeurs }),
  apresMatchBilan: (matchId: string, corps: Partial<BilanMatch>) =>
    req<BilanMatch>(route("put", "/apres-match/matchs/{matchId}/bilan", { path: { matchId } }), { body: corps }),

  exporterPrematch: async (equipeId: string, adversaireId: string, matchId: string | null, pages: string[], format: "pptx" | "pdf" = "pptx", apercu = false) => {
    const r = route("get", "/analyse/prematch/export", {
      query: { equipeId, adversaireId, pages: pages.join(","), format, apercu: apercu ? "1" : undefined, matchId: matchId || undefined },
    });
    const { response: res, texteErreur } = await appelBrut(r, undefined, true); // binaire : jamais memorise
    if (!res.ok) throw new ApiError(res.status, r.chemin, jsonOuNull(texteErreur));
    return { fichier: await res.blob(), nom: nomFichier(res.headers.get("Content-Disposition")) };
  },
  /** Le rapport d'apres-match d'un de mes matchs en PowerPoint ou en PDF : le fichier et le nom que propose le serveur. */
  exporterApresMatch: async (matchId: string, format: "pptx" | "pdf" = "pptx") => {
    const r = route("get", "/analyse-jeu/matchs/{matchId}/export", { path: { matchId }, query: { format } });
    const { response: res, texteErreur } = await appelBrut(r, undefined, true);
    if (!res.ok) throw new ApiError(res.status, r.chemin, jsonOuNull(texteErreur));
    return { fichier: await res.blob(), nom: nomFichier(res.headers.get("Content-Disposition")) };
  },

  /* ---- IA : entrainement et modeles de prediction (administrateur) ---- */
  iaEtat: () => req<EtatIa>(route("get", "/ia/etat")),
  iaEntrainements: () => req<EntrainementResume[]>(route("get", "/ia/entrainements")),
  iaEntrainement: (id: string) => req<EntrainementDetail>(route("get", "/ia/entrainements/{id}", { path: { id } })),
  /** Progression et statut sans le resultat detaille : fait pour etre interroge chaque seconde. */
  iaResume: (id: string) => req<EntrainementResume>(route("get", "/ia/entrainements/{id}/resume", { path: { id } })),
  iaLancer: (body: { optimiser?: boolean; saisonIds?: string[] }) =>
    req<EntrainementResume>(route("post", "/ia/entrainements"), { body }),
  iaAnnuler: (id: string) => req<EntrainementResume>(route("post", "/ia/entrainements/{id}/annuler", { path: { id } })),
  iaModeles: () => req<ModeleListe[]>(route("get", "/ia/modeles")),
  iaActiver: (id: string) => req<void>(route("post", "/ia/modeles/{id}/activer", { path: { id } })),
  iaDesactiver: () => req<void>(route("post", "/ia/modeles/desactiver")),
  iaSupprimerModele: (id: string) => req<void>(route("delete", "/ia/modeles/{id}", { path: { id } })),
  /** Active ou suspend le reentrainement automatique du mercredi. */
  iaDefinirPlanning: (actif: boolean) => req<PlanningIa>(route("put", "/ia/planning"), { body: { actif } }),

  /* ---- Saisons ---- */
  saisons: () => req<any[]>(route("get", "/saisons"), { fallback: [] }),
  saisonActive: () => req<any>(route("get", "/saisons/active"), { fallback: null }),
  activerSaison: (id: string) =>
    req<any>(route("patch", "/saisons/{id}/activer", { path: { id } })),
  creerSaison: (body: { nom: string; anneeDebut: number; actif?: boolean }) =>
    req<any>(route("post", "/saisons"), { body }),
  /** clubId optionnel : limite le clone aux equipes de ce club (sinon tous les clubs). */
  autoCloneSaison: (id: string, clubId?: string) =>
    req<any>(route("post", "/saisons/{id}/auto-clone", { path: { id }, query: { clubId } })),

  /* ---- Equipes ---- */
  equipes: (filtres?: string | { clubId?: string; saisonId?: string }) => {
    const f = typeof filtres === "string" ? { clubId: filtres } : (filtres ?? {});
    return req<any[]>(route("get", "/equipes", { query: { clubId: f.clubId, saisonId: f.saisonId } }), { fallback: [] });
  },

  /** Effectif d'une equipe avec stats filtrees sur ses propres matchs
   *  (matchs, buts, cartons...) et fatigue globale (toutes equipes). */
  effectifEquipe: (equipeId: string) =>
    req<any[]>(route("get", "/joueurs/effectif", { query: { equipeId } }), { fallback: [] }),

  /* ---- Tactique ---- */
  /** Plan de jeu de l'equipe (pour un match, ou plan courant) ; null s'il n'y en a pas. */
  tactique: (equipeId: string, matchId?: string | null) =>
    req<TactiquePlan | null>(route("get", "/tactiques", { query: { equipeId, matchId: matchId || undefined } }), { fallback: null }),
  /** Plan prepare contre feuille de match jouee : pour `matchId`, sinon le dernier match joue qui avait un plan. */
  planContreRealise: (equipeId: string, matchId?: string | null) =>
    req<PlanContreRealise | null>(
      route("get", "/tactiques/comparaison", { query: { equipeId, matchId: matchId || undefined } }), { fallback: null }),
  /** Enregistre le plan. Refus 422 (code REGLE_MUTATIONS) si plus de 6 mutes dont 2 hors delai. */
  enregistrerTactique: (plan: {
    equipeId: string; matchId?: string | null; formation: string; titulaires: (string | null)[];
    remplacants: string[]; capitaineId?: string | null; notes?: string | null; numeros?: Record<string, number> | null;
  }) => req<TactiquePlan>(route("put", "/tactiques"), { body: plan }),
  supprimerTactique: (equipeId: string, matchId?: string | null) =>
    req<{ ok: boolean; supprime: boolean }>(
      route("delete", "/tactiques", { query: { equipeId, matchId: matchId || undefined } })),

  /* ---- Auth (les jetons restent dans les cookies HttpOnly du serveur Next) ---- */
  authLogin: (login: string, password: string) =>
    session<{ user: any }>("/api/session/login", { login, password }),
  authMe: () => req<any>(route("get", "/auth/me")),
  authChangePassword: (oldPassword: string, newPassword: string) =>
    session<{ user: any }>("/api/session/mot-de-passe", { oldPassword, newPassword }),
  /** Acceptation des conditions d'utilisation (version courante). */
  accepterCgu: (version: string) => req<any>(route("post", "/auth/cgu"), { body: { version } }),

  /* ---- Journal d'audit (admin) ---- */
  journalAudit: (filtres: { action?: string; utilisateurId?: string; page?: number; parPage?: number } = {}) =>
    req<PageJournal>(route("get", "/audit", {
      query: { ...filtres, page: filtres.page?.toString(), parPage: filtres.parPage?.toString() },
    })),

  /* ---- Droits des personnes (admin) ---- */
  droitsChercher: (type: "joueurs" | "comptes", q: string) =>
    req<{ id: string; nom: string; prenom: string | null; clubId: string | null; reference: string | null; anonymise?: boolean }[]>(
      route("post", type === "joueurs" ? "/droits/joueurs/recherche" : "/droits/comptes/recherche"),
      { body: { q } },
    ),
  droitsExporter: (type: "joueurs" | "comptes", id: string) =>
    req<Record<string, unknown>>(route("get", type === "joueurs" ? "/droits/joueurs/{id}/export" : "/droits/comptes/{id}/export", { path: { id } })),
  droitsEffacer: (type: "joueurs" | "comptes", id: string, simulation: boolean) =>
    req<{ simulation: boolean; bilan: Record<string, number> }>(
      route("post", type === "joueurs" ? "/droits/joueurs/{id}/effacement" : "/droits/comptes/{id}/effacement", { path: { id } }),
      { body: { simulation } },
    ),

  /* ---- Demandes de droits et signalements ---- */
  signalerErreurJoueur: (joueurId: string, categorie: string) =>
    req<{ reference: string }>(route("post", "/demandes-droits/signalements"), { body: { joueurId, categorie } }),
  demandesDroits: (statut?: "recue" | "en_cours" | "traitee" | "refusee") =>
    req<DemandeDroitLigne[]>(route("get", "/demandes-droits", statut ? { query: { statut } } : {})),
  enregistrerDemandeDroit: (type: string, objet: string, cibleId?: string) =>
    req<DemandeDroitLigne>(route("post", "/demandes-droits"), { body: { type, objet, ...(cibleId ? { cibleId } : {}) } }),
  changerStatutDemande: (id: string, statut: string) =>
    req<DemandeDroitLigne>(route("patch", "/demandes-droits/{id}", { path: { id } }), { body: { statut } }),

  /* ---- Utilisateurs (admin) ---- */
  utilisateurs: () => req<any[]>(route("get", "/utilisateurs"), { fallback: [] }),
  createUtilisateur: (body: Json) =>
    req<any>(route("post", "/utilisateurs"), { body }),
  updateUtilisateur: (id: string, body: Json) =>
    req<any>(route("patch", "/utilisateurs/{id}", { path: { id } }), { body }),
  deleteUtilisateur: (id: string) =>
    req<any>(route("delete", "/utilisateurs/{id}", { path: { id } })),
  /** Lien a usage unique ou la personne choisit son mot de passe ; en creer un coupe le precedent. */
  lienActivation: (id: string) =>
    req<{ jeton: string; expireLe: string }>(route("post", "/utilisateurs/{id}/lien", { path: { id } })),

  /* ---- Accueil d'un nouveau club (choisir le club : /api/session/club, qui renouvelle aussi la session) ---- */
  accueil: () => req<EtatAccueil>(route("get", "/accueil")),
  suivreEquipes: (equipeIds: string[]) => req<EtatAccueil>(route("post", "/accueil/equipes"), { body: { equipeIds } }),
  updateClub: (id: string, body: Json) => req<Club>(route("patch", "/clubs/{id}", { path: { id } }), { body }),

  /* ---- Joueurs : recherche + attache + creation dans equipe ---- */
  /** Recherche un joueur par nom dans toute la base (au moins 2 lettres). */
  /** En POST : le nom cherche n'apparait dans aucune URL (journaux des serveurs). */
  searchJoueurs: (q: string) =>
    req<any[]>(route("post", "/joueurs/recherche"), { body: { q }, fallback: [] }),
  /** Recherche avancee par criteres (poste, saison, categorie, division, club, situation une autre saison). */
  rechercheAvanceeJoueurs: (criteres: CriteresApi) =>
    req<ReponseRecherche>(route("post", "/joueurs/recherche-avancee"), { body: criteres }),
  /** Saisons, niveaux (categorie, division) et saisons par defaut du formulaire de recherche avancee. */
  optionsRechercheJoueurs: () => req<OptionsRecherche>(route("get", "/joueurs/recherche-avancee/options")),
  /** Attache un joueur existant a une equipe. */
  attachJoueur: (equipeId: string, joueurId: string) =>
    req<any>(route("post", "/joueurs/equipe/{equipeId}/attach/{joueurId}", { path: { equipeId, joueurId } })),
  /** Detache un joueur d'une equipe (le joueur reste en base). */
  detachJoueur: (equipeId: string, joueurId: string) =>
    req<any>(route("delete", "/joueurs/equipe/{equipeId}/attach/{joueurId}", { path: { equipeId, joueurId } })),
  /** Cree un joueur ET l'attache directement a l'equipe. */
  createJoueurDansEquipe: (equipeId: string, body: Json) =>
    req<any>(route("post", "/joueurs/equipe/{equipeId}/create", { path: { equipeId } }), { body }),
  /** Stats joueurs DU CHAMPIONNAT (pas globales). */
  joueursChampionnat: (equipeId: string) =>
    req<any[]>(route("get", "/joueurs/championnat", { query: { equipeId } }), { fallback: [] }),

  /** Admin : clones provisoires de la saison precedente devenus doublons de la vraie
   *  equipe. Simulation par defaut (`appliquer` = true pour fusionner). null si non admin. */
  reconcilierEquipes: (appliquer = false) =>
    req<any>(route("post", "/equipes/maintenance/reconcilier", { query: appliquer ? { appliquer: "true" } : {} }), {
      fallback: null,
    }),

  /* ---- Equipes : clone saison ---- */
  /** Clone toutes les equipes d'un club d'une saison vers une autre. */
  cloneEquipesSaison: (body: { clubId: string; fromSaisonId: string; toSaisonId: string }) =>
    req<{ creees: number; existaient: number }>(route("post", "/equipes/clone-saison"), { body }),
};
