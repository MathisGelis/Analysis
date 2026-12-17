// src/features/comparateur/lib/comparateur.ts
//
// Le comparateur de joueurs : jusqu'a quatre joueurs du championnat, compares sur ce que l'app sait deja d'eux (matchs, titularisations,
// minutes, buts, passes decisives, cartons), rapporte a 90 minutes, avec leur rang parmi les joueurs du meme poste. Rien n'est invente :
// un joueur sans minutes n'a pas de « par 90 ». Fonctions pures.

import { famillePoste, type FamillePoste, MINUTES_MIN_PAR90, par90 } from "@/features/analyse-jeu/lib/stats-joueur";

/** Un joueur du championnat tel que le renvoie GET /joueurs/championnat (stats de la poule, saison choisie). */
export interface JoueurChamp {
  id: string | null;
  licence: string | null;
  nom: string;
  prenom: string | null;
  clubId: string;
  equipeId?: string;
  poste: string | null;
  numeroFavori?: number | null;
  matchs: number;
  titularisations: number;
  minutes: number;
  buts: number;
  passesDecisives: number;
  cartonsJaunes: number;
  cartonsRouges: number;
}

export const MAX_COMPARES = 4;
/** Les joueurs du meme poste qui servent de reference au rang : ceux qui ont assez joue. */
export const MINUTES_REFERENCE = 270;
/** Sous ce nombre de minutes, la lecture est marquee « peu fiable ». */
export const MINUTES_FIABLES = 450;

/** Identifiant stable d'un joueur de la poule : sa fiche, sinon sa licence, sinon son nom dans son club. */
export function cleJoueur(j: Pick<JoueurChamp, "id" | "licence" | "nom" | "prenom" | "clubId">): string {
  if (j.id) return j.id;
  if (j.licence) return `lic:${j.licence}`;
  return `n:${j.clubId}|${j.nom}|${j.prenom ?? ""}`;
}

export const nomComplet = (j: Pick<JoueurChamp, "nom" | "prenom">): string => [j.prenom, j.nom].filter(Boolean).join(" ");

/** La selection lue dans l'URL (`?j=a,b,c`) : sans doublon, au plus MAX_COMPARES, en gardant l'ordre. */
export function lireSelection(brut: string | string[] | undefined): string[] {
  const texte = Array.isArray(brut) ? brut.join(",") : (brut ?? "");
  return [...new Set(texte.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, MAX_COMPARES);
}

export const ecrireSelection = (cles: readonly string[]): string => cles.join(",");

export const famille = (j: Pick<JoueurChamp, "poste" | "numeroFavori">): FamillePoste => famillePoste(j.poste, j.numeroFavori);

/** Les cartons ponderes (un rouge pese trois jaunes), pour une mesure de discipline. */
export const cartonsPonderes = (j: Pick<JoueurChamp, "cartonsJaunes" | "cartonsRouges">): number => j.cartonsJaunes + 3 * j.cartonsRouges;

export type CleMesure = "butsPar90" | "passesPar90" | "minutesParMatch" | "titulairePct" | "cartonsPar90";

export interface Mesure {
  cle: CleMesure;
  libelle: string;
  /** Une valeur plus basse est meilleure (cartons). */
  inverse?: boolean;
  /** Dans le radar des joueurs de champ ; les gardiens n'ont que le temps de jeu et la discipline. */
  champ: boolean;
  unite: string;
  decimales: number;
}

export const MESURES: readonly Mesure[] = [
  { cle: "butsPar90", libelle: "Buts", champ: true, unite: "/90", decimales: 2 },
  { cle: "passesPar90", libelle: "Passes décisives", champ: true, unite: "/90", decimales: 2 },
  { cle: "minutesParMatch", libelle: "Minutes par match", champ: false, unite: "min", decimales: 0 },
  { cle: "titulairePct", libelle: "Titulaire", champ: false, unite: "% des matchs", decimales: 0 },
  { cle: "cartonsPar90", libelle: "Cartons (jaune = 1, rouge = 3)", inverse: true, champ: false, unite: "/90", decimales: 2 },
];

/** Les mesures d'un joueur : null quand il n'a pas de quoi les calculer (aucune minute, aucun match). */
export function mesuresDe(j: JoueurChamp): Record<CleMesure, number | null> {
  return {
    butsPar90: par90(j.buts, j.minutes),
    passesPar90: par90(j.passesDecisives, j.minutes),
    minutesParMatch: j.matchs > 0 ? Math.round(j.minutes / j.matchs) : null,
    titulairePct: j.matchs > 0 ? Math.round((j.titularisations / j.matchs) * 100) : null,
    cartonsPar90: par90(cartonsPonderes(j), j.minutes),
  };
}

/**
 * Le rang d'une valeur parmi celles de la reference, de 0 (la plus faible) a 100 (la meilleure), les egalites a mi-chemin. Pour une mesure
 * inverse (cartons) la plus basse est la meilleure. null sans reference.
 */
export function percentile(valeur: number, reference: readonly number[], inverse = false): number | null {
  if (reference.length === 0) return null;
  const moins = reference.filter((v) => (inverse ? v > valeur : v < valeur)).length;
  const egaux = reference.filter((v) => v === valeur).length;
  return Math.round(((moins + egaux / 2) / reference.length) * 100);
}

/** Les joueurs qui servent de reference au rang d'un joueur : meme famille de poste, assez de minutes (famille inconnue : tous les joueurs de champ). */
export function referenceDe(j: JoueurChamp, pool: readonly JoueurChamp[]): JoueurChamp[] {
  const f = famille(j);
  return pool.filter((p) => p.minutes >= MINUTES_REFERENCE && (f === "inconnue" ? famille(p) !== "gardien" : famille(p) === f));
}

export interface LigneComparee {
  cle: string;
  joueur: JoueurChamp;
  famille: FamillePoste;
  mesures: Record<CleMesure, number | null>;
  /** Rang 0 a 100 parmi les joueurs du meme poste de la poule, par mesure. */
  rangs: Record<CleMesure, number | null>;
  fiable: boolean;
}

export function comparer(selection: readonly JoueurChamp[], pool: readonly JoueurChamp[]): LigneComparee[] {
  const memo = new Map<FamillePoste, { mesures: Record<CleMesure, number | null>; }[]>();
  return selection.map((j) => {
    const f = famille(j);
    if (!memo.has(f)) memo.set(f, referenceDe(j, pool).map((p) => ({ mesures: mesuresDe(p) })));
    const ref = memo.get(f)!;
    const mesures = mesuresDe(j);
    const rangs = {} as Record<CleMesure, number | null>;
    for (const m of MESURES) {
      const v = mesures[m.cle];
      rangs[m.cle] = v === null ? null : percentile(v, ref.map((r) => r.mesures[m.cle]).filter((x): x is number => x !== null), m.inverse);
    }
    return { cle: cleJoueur(j), joueur: j, famille: f, mesures, rangs, fiable: j.minutes >= MINUTES_FIABLES };
  });
}

/** Les axes du radar : les gardiens seuls n'ont que le temps de jeu et la discipline (pas de buts ni de passes a comparer). */
export function mesuresDuRadar(lignes: readonly LigneComparee[]): Mesure[] {
  const tousGardiens = lignes.length > 0 && lignes.every((l) => l.famille === "gardien");
  return MESURES.filter((m) => !tousGardiens || !m.champ);
}

/** Le meilleur de chaque mesure : les cles des joueurs a egalite en tete, vide s'il n'y a qu'une valeur ou qu'un joueur. */
export function meilleurs(lignes: readonly LigneComparee[], m: Mesure): Set<string> {
  const valeurs = lignes.filter((l) => l.mesures[m.cle] !== null);
  if (valeurs.length < 2) return new Set();
  const cible = m.inverse ? Math.min(...valeurs.map((l) => l.mesures[m.cle] as number)) : Math.max(...valeurs.map((l) => l.mesures[m.cle] as number));
  if (valeurs.every((l) => l.mesures[m.cle] === cible)) return new Set();
  return new Set(valeurs.filter((l) => l.mesures[m.cle] === cible).map((l) => l.cle));
}

/** Une phrase de lecture : le meilleur profil moyen, et les joueurs dont les minutes sont trop faibles pour conclure. */
export function lecture(lignes: readonly LigneComparee[], mesures: readonly Mesure[]): string {
  if (lignes.length < 2) return "Choisis au moins deux joueurs pour les comparer.";
  const moyennes = lignes.map((l) => {
    const r = mesures.map((m) => l.rangs[m.cle]).filter((x): x is number => x !== null);
    return r.length ? Math.round(r.reduce((s, x) => s + x, 0) / r.length) : null;
  });
  const valides = lignes.map((l, i) => ({ l, m: moyennes[i] })).filter((x): x is { l: LigneComparee; m: number } => x.m !== null);
  const morceaux: string[] = [];
  if (valides.length >= 2) {
    const tete = valides.reduce((a, b) => (b.m > a.m ? b : a));
    morceaux.push(`${nomComplet(tete.l.joueur)} a le meilleur profil moyen (rang ${tete.m} sur 100 parmi les joueurs du même poste).`);
  }
  for (const l of lignes.filter((x) => !x.fiable)) morceaux.push(`${nomComplet(l.joueur)} n'a joué que ${l.joueur.minutes} minutes : lecture à confirmer.`);
  return morceaux.join(" ") || "Pas assez de minutes jouées pour classer ces joueurs.";
}

/** Un « par 90 » est a prendre avec prudence sous MINUTES_MIN_PAR90 minutes. */
export const parNonFiable = (j: Pick<JoueurChamp, "minutes">): boolean => j.minutes < MINUTES_MIN_PAR90;

export type FiltrePoste = "tous" | Exclude<FamillePoste, "inconnue">;

/** Le choix de joueurs : filtre par poste, par nom (sans accent ni casse) et par club, les plus utilises d'abord ; ceux deja choisis exclus. */
export function proposer(pool: readonly JoueurChamp[], f: { poste: FiltrePoste; recherche: string; clubId: string | null; exclus: ReadonlySet<string> }, limite = 30): JoueurChamp[] {
  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const q = norm(f.recherche.trim());
  return pool
    .filter((j) => !f.exclus.has(cleJoueur(j)))
    .filter((j) => f.poste === "tous" || famille(j) === f.poste)
    .filter((j) => !f.clubId || j.clubId === f.clubId)
    .filter((j) => !q || norm(nomComplet(j)).includes(q) || norm(`${j.nom} ${j.prenom ?? ""}`).includes(q))
    .sort((a, b) => b.minutes - a.minutes || a.nom.localeCompare(b.nom, "fr"))
    .slice(0, limite);
}
