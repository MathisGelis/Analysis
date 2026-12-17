// src/features/acces/mineurs.ts
//
// Protection des joueurs de moins de 15 ans des AUTRES clubs : un autre club ne voit d'eux que leur prenom et l'initiale de leur
// nom (« Lucas M. »), jamais leur nom complet ni rien de prive. Un joueur est protege quand sa date de naissance le dit, ou, faute
// de date, quand il joue dans une equipe de categorie U15 ou plus jeune. Fonctions pures.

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

/** Une categorie d'equipe de jeunes de moins de 15 ans (U6 ... U15). */
export function categorieProtegee(categorie: string | null | undefined): boolean {
  const m = /^\s*U\s*-?\s*(\d{1,2})\b/i.exec(categorie ?? "");
  return !!m && Number(m[1]) <= AGE_PROTEGE;
}

/** Ce que l'API sait des joueurs proteges, recalcule regulierement (voir MineursService). */
export interface InstantaneMineurs {
  ids: ReadonlySet<string>;
  licences: ReadonlySet<string>;
  equipes: ReadonlySet<string>;
}

export const INSTANTANE_VIDE: InstantaneMineurs = { ids: new Set(), licences: new Set(), equipes: new Set() };

/** Un objet de la reponse decrit-il un joueur protege ? (date de naissance, fiche, licence, ou equipe de jeunes). */
export function estJoueurProtege(o: Record<string, unknown>, inst: InstantaneMineurs, maintenant: Date): boolean {
  if (typeof o.nom !== "string") return false;
  if (typeof o.dateNaissance === "string") {
    const age = ageAu(o.dateNaissance, maintenant);
    if (age !== null) return age < AGE_PROTEGE;
  }
  if (typeof o.id === "string" && inst.ids.has(o.id)) return true;
  if (typeof o.joueurId === "string" && inst.ids.has(o.joueurId)) return true;
  if (typeof o.licence === "string" && inst.licences.has(o.licence)) return true;
  if (typeof o.equipeId === "string" && inst.equipes.has(o.equipeId)) return true;
  return false;
}

/** « Martin » -> « M. » : le prenom reste, le nom se reduit a son initiale. */
export const initiale = (nom: string): string => {
  const premiere = nom.trim().charAt(0);
  return premiere ? `${premiere.toUpperCase()}.` : "";
};
