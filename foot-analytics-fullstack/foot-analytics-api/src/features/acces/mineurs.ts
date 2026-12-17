// src/features/acces/mineurs.ts
//
// Protection des joueurs de moins de 15 ans des AUTRES clubs : un autre club ne voit d'eux que leur prenom et l'initiale de leur
// nom (« Lucas M. »), jamais leur nom complet ni rien de prive. Un joueur est protege quand sa date de naissance le dit, ou quand
// il a ete aligne dans une equipe de jeunes dont l'age le plus eleve, vieilli des saisons ecoulees, reste sous 15 ans (une U13 d'il
// y a un an : 12 + 1 = 13 ans au plus aujourd'hui). Une date de naissance ne leve jamais la protection d'un joueur aligne en jeunes
// (une date fausse ou provisoire ne doit pas l'exposer). Fonctions pures.

import { parseDateFlexible } from "@/common/dates";

export const AGE_PROTEGE = 15;

/** Age revolu a la date donnee, null si la date de naissance est illisible. */
export function ageAu(dateNaissance: string | null | undefined, maintenant: Date): number | null {
  const t = parseDateFlexible(dateNaissance ?? null);
  if (t === null) return null;
  const n = new Date(t);
  let age = maintenant.getUTCFullYear() - n.getUTCFullYear();
  const avant =
    maintenant.getUTCMonth() < n.getUTCMonth() ||
    (maintenant.getUTCMonth() === n.getUTCMonth() && maintenant.getUTCDate() < n.getUTCDate());
  if (avant) age--;
  return age;
}

/** Les appellations des categories de jeunes sans numero, et l'age le plus eleve qu'on y trouve. */
const CATEGORIES_NOMMEES: readonly [RegExp, number][] = [
  [/d[ée]butant|foot animation|baby/i, 7],
  [/[ée]cole de foot|poussin/i, 9],
  [/pupille|benjamin/i, 11],
  [/minime/i, 13],
];

/** L'age le plus eleve des joueurs d'une categorie de jeunes (« U13 » -> 12), null pour une categorie adulte ou inconnue. */
export function ageMaxCategorie(categorie: string | null | undefined): number | null {
  const texte = categorie ?? "";
  const u = /\bU\s*-?\s*(\d{1,2})\b/i.exec(texte);
  if (u) return Number(u[1]) - 1;
  const ans = /\b(\d{1,2})\s*ans\b/i.exec(texte);
  if (ans) return Number(ans[1]);
  for (const [motif, age] of CATEGORIES_NOMMEES) if (motif.test(texte)) return age;
  return null;
}

/** Une equipe de cette categorie, d'une saison commencee en `anneeSaison`, peut-elle compter des joueurs de moins de 15 ans aujourd'hui ? */
export function equipeProtegee(
  categorie: string | null | undefined,
  anneeSaison: number | null | undefined,
  anneeCourante: number,
): boolean {
  const max = ageMaxCategorie(categorie);
  if (max === null) return false;
  return max + Math.max(0, anneeCourante - (anneeSaison ?? anneeCourante)) < AGE_PROTEGE;
}

/** Le nom d'une personne ramene a une forme comparable : sans accent, en majuscules, espaces et tirets simplifies. */
export const cleNom = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u2019/g, "'")
    .toUpperCase()
    .replace(/[^A-Z' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export interface NomProtege {
  prenom: string | null;
  nom: string;
  /** Les clubs du joueur : il n'est montre en entier qu'a ceux-la. */
  clubs: Set<string>;
}

/** Ce que l'API sait des joueurs proteges, recalcule regulierement (voir MineursService). */
export interface InstantaneMineurs {
  ids: ReadonlySet<string>;
  licences: ReadonlySet<string>;
  equipes: ReadonlySet<string>;
  /** Par nom complet (« NOM PRENOM » et « PRENOM NOM ») : pour les noms ecrits en texte libre (feuilles, rapports). */
  noms: ReadonlyMap<string, NomProtege>;
}

export const INSTANTANE_VIDE: InstantaneMineurs = { ids: new Set(), licences: new Set(), equipes: new Set(), noms: new Map() };

/** Ajoute un joueur protege a l'index des noms (les deux ordres). */
export function indexerNom(
  noms: Map<string, NomProtege>,
  nom: string | null | undefined,
  prenom: string | null | undefined,
  clubId: string | null | undefined,
) {
  // Sans prenom, un nom seul (« MARTIN ») ressemblerait a trop de textes : on ne l'indexe pas.
  if (!nom?.trim() || !prenom?.trim()) return;
  for (const forme of [`${nom} ${prenom ?? ""}`, `${prenom ?? ""} ${nom}`]) {
    const cle = cleNom(forme);
    if (!cle) continue;
    const e = noms.get(cle) ?? { prenom: prenom?.trim() || null, nom: nom.trim(), clubs: new Set<string>() };
    if (clubId) e.clubs.add(clubId);
    noms.set(cle, e);
  }
}

/** « Martin » -> « M. » : le nom se reduit a son initiale. */
export const initiale = (nom: string): string => {
  const premiere = nom.trim().charAt(0);
  return premiere ? `${premiere.toUpperCase()}.` : "";
};

/** « Lucas M. » ; sans prenom : « M. ». */
export const pseudonyme = (prenom: string | null | undefined, nom: string): string =>
  [prenom?.trim(), initiale(nom)].filter(Boolean).join(" ");

/**
 * Un objet de la reponse (d'un autre club que celui du compte) decrit-il un joueur protege ? Il faut qu'il ressemble a un joueur
 * (un nom, et un prenom, une licence ou un identifiant de joueur), pour ne pas prendre une equipe ou un club pour un joueur.
 */
export function estJoueurProtege(o: Record<string, unknown>, inst: InstantaneMineurs, maintenant: Date, clubId?: string | null): boolean {
  if (typeof o.nom !== "string") return false;
  const joueur = "prenom" in o || "licence" in o || "joueurId" in o || "dateNaissance" in o || "numeroFavori" in o;
  if (!joueur) return false;
  if (typeof o.dateNaissance === "string") {
    const age = ageAu(o.dateNaissance, maintenant);
    if (age !== null && age < AGE_PROTEGE) return true;
  }
  if (typeof o.id === "string" && inst.ids.has(o.id)) return true;
  if (typeof o.joueurId === "string" && inst.ids.has(o.joueurId)) return true;
  if (typeof o.licence === "string" && inst.licences.has(o.licence)) return true;
  if (typeof o.equipeId === "string" && inst.equipes.has(o.equipeId)) return true;
  const e = inst.noms.get(cleNom(`${o.nom} ${typeof o.prenom === "string" ? o.prenom : ""}`));
  return !!e && (!clubId || e.clubs.has(clubId));
}

/** Nombre de mots d'un nom indexe, au plus (« DU PONT Marie-Elodie » : 4 mots une fois les tirets retires). */
const MOTS_MAX = 5;

/**
 * Un texte libre qui contient le nom complet d'un joueur protege (« MARTIN Lucas », « Forte dependance a Lucas Martin ») : le nom y
 * est remplace par son pseudonyme, sauf pour un compte qui gere tous les clubs du joueur. null : le texte ne contient aucun nom
 * protege. La recherche se fait sur des suites de mots entiers, sans accent ni casse.
 */
export function nomLibreProtege(texte: string, inst: InstantaneMineurs, gereClub: (clubId: string) => boolean): string | null {
  if (texte.length > 400 || !texte.includes(" ") || inst.noms.size === 0) return null;
  const mots = [...texte.matchAll(/[\p{L}'\u2019]+/gu)].map((m) => ({
    debut: m.index ?? 0,
    fin: (m.index ?? 0) + m[0].length,
    cle: cleNom(m[0]),
  }));
  if (mots.length < 2) return null;
  const remplacements: { debut: number; fin: number; par: string }[] = [];
  for (let i = 0; i < mots.length; i++) {
    for (let n = Math.min(MOTS_MAX, mots.length - i); n >= 2; n--) {
      const e = inst.noms.get(
        mots
          .slice(i, i + n)
          .map((m) => m.cle)
          .join(" "),
      );
      if (!e || [...e.clubs].every((c) => gereClub(c))) continue;
      remplacements.push({ debut: mots[i].debut, fin: mots[i + n - 1].fin, par: pseudonyme(e.prenom, e.nom) });
      i += n - 1;
      break;
    }
  }
  if (remplacements.length === 0) return null;
  let sortie = texte;
  for (const r of remplacements.reverse()) sortie = sortie.slice(0, r.debut) + r.par + sortie.slice(r.fin);
  return sortie;
}
