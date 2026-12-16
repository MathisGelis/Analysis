// src/features/exercices/lib/materiel.ts
//
// Le materiel d'un exercice se CALCULE depuis son schema : chaque plot, but, ballon ou joueur place est compte (un joueur
// = une chasuble de sa couleur). S'y ajoute ce que le coach note a la main (chronometre, bidons...). Pour une seance, le
// materiel de ses exercices est regroupe : le maximum de chaque piece si les ateliers se suivent (on reutilise le meme
// materiel), la somme s'ils sont montes en meme temps. Fonctions pures.

import type { CouleurJoueur, ElementSchema } from "./exercice-types";

/** Cle -> quantite. Cles : un type d'objet ("plot", "but"...) ou "chasuble:<couleur>". */
export type CompteMateriel = Record<string, number>;

const NOMS: Record<string, [string, string]> = {
  but: ["but", "buts"],
  minibut: ["mini-but", "mini-buts"],
  ballon: ["ballon", "ballons"],
  plot: ["plot", "plots"],
  jalon: ["jalon", "jalons"],
  cerceau: ["cerceau", "cerceaux"],
  mannequin: ["mannequin", "mannequins"],
  echelle: ["échelle de rythme", "échelles de rythme"],
};
const ORDRE = ["but", "minibut", "ballon", "plot", "jalon", "cerceau", "mannequin", "echelle"];
const PLURIEL_COULEUR: Record<CouleurJoueur, string> = { bleu: "bleues", jaune: "jaunes", rouge: "rouges", vert: "vertes", blanc: "blanches", noir: "noires" };

const PREFIXE_CHASUBLE = "chasuble:";

/** Quantites de chaque piece de materiel dessinee sur le schema. */
export function compterMateriel(schema: readonly ElementSchema[]): CompteMateriel {
  const c: CompteMateriel = {};
  for (const e of schema) {
    const cle = e.t === "joueur" ? PREFIXE_CHASUBLE + e.couleur : e.t in NOMS ? e.t : null;
    if (cle) c[cle] = (c[cle] ?? 0) + 1;
  }
  return c;
}

/** Regroupe le materiel de plusieurs exercices : `additionner` = montes en meme temps, sinon on garde le maximum de chaque piece. */
export function fusionnerMateriel(comptes: readonly CompteMateriel[], additionner: boolean): CompteMateriel {
  const sortie: CompteMateriel = {};
  for (const c of comptes) {
    for (const [cle, n] of Object.entries(c)) sortie[cle] = additionner ? (sortie[cle] ?? 0) + n : Math.max(sortie[cle] ?? 0, n);
  }
  return sortie;
}

/** Les ajouts a la main de plusieurs exercices, sans doublon, dans l'ordre. */
export function fusionnerExtras(listes: readonly (readonly string[])[]): string[] {
  return [...new Set(listes.flat())];
}

/** "4 plots", "1 but", "5 chasubles jaunes", "1 chasuble bleu". */
export function libelleMateriel(cle: string, n: number): { quantite: number; texte: string } {
  if (cle.startsWith(PREFIXE_CHASUBLE)) {
    const couleur = cle.slice(PREFIXE_CHASUBLE.length) as CouleurJoueur;
    return { quantite: n, texte: n > 1 ? `chasubles ${PLURIEL_COULEUR[couleur] ?? couleur}` : `chasuble ${couleur}` };
  }
  const [un, plusieurs] = NOMS[cle] ?? [cle, cle];
  return { quantite: n, texte: n > 1 ? plusieurs : un };
}

/** Cles triees : le materiel de terrain d'abord, les chasubles en dernier (par couleur). */
export function ordreMateriel(compte: CompteMateriel): string[] {
  return Object.keys(compte).sort((a, b) => {
    const ca = a.startsWith(PREFIXE_CHASUBLE);
    const cb = b.startsWith(PREFIXE_CHASUBLE);
    if (ca !== cb) return ca ? 1 : -1;
    if (ca) return a < b ? -1 : 1;
    return ORDRE.indexOf(a) - ORDRE.indexOf(b);
  });
}

export interface LigneMateriel {
  cle: string;
  quantite: number | null;
  texte: string;
}

/** Les lignes a afficher : les pieces comptees puis les ajouts a la main (sans quantite). */
export function lignesMateriel(compte: CompteMateriel, extras: readonly string[] = []): LigneMateriel[] {
  return [
    ...ordreMateriel(compte).map((cle) => ({ cle, ...libelleMateriel(cle, compte[cle]) })),
    ...extras.map((texte) => ({ cle: `extra:${texte}`, quantite: null, texte })),
  ];
}

/** "2 ballons, 4 plots, 5 chasubles jaunes, Chronometre" : pour la copie dans le presse-papiers et la recherche. */
export function texteMateriel(compte: CompteMateriel, extras: readonly string[] = []): string {
  return lignesMateriel(compte, extras)
    .map((l) => (l.quantite === null ? l.texte : `${l.quantite} ${l.texte}`))
    .join(", ");
}
