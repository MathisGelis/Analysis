// src/features/exercices/lib/filtres.ts
//
// Filtres de la bibliotheque : categories et themes a choix multiples, plus une recherche libre. Une categorie (ou un
// theme) coche suffit : un exercice est garde s'il a AU MOINS UNE des categories cochees ET AU MOINS UN des themes coches.
// Fonctions pures.

import type { Exercice, FamilleThemes } from "./exercice-types";
import { compterMateriel, texteMateriel } from "./materiel";

export interface Filtres {
  categories: ReadonlySet<string>;
  themes: ReadonlySet<string>;
  recherche: string;
}

export const FILTRES_VIDES: Filtres = { categories: new Set(), themes: new Set(), recherche: "" };

/** Ajoute ou retire une valeur, sans modifier l'ensemble d'origine. */
export function basculer(ensemble: ReadonlySet<string>, valeur: string): Set<string> {
  const s = new Set(ensemble);
  if (s.has(valeur)) s.delete(valeur);
  else s.add(valeur);
  return s;
}

/** Coche (ou decoche si tous le sont deja) tous les themes d'une famille. */
export function basculerFamille(selection: ReadonlySet<string>, famille: FamilleThemes): Set<string> {
  const ids = famille.sousThemes.map((s) => s.id);
  const s = new Set(selection);
  const toutCoche = ids.every((id) => s.has(id));
  for (const id of ids) {
    if (toutCoche) s.delete(id);
    else s.add(id);
  }
  return s;
}

const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Nom lisible de chaque theme, par identifiant. */
export function nomsDesThemes(familles: readonly FamilleThemes[]): Map<string, string> {
  return new Map(familles.flatMap((f) => f.sousThemes.map((s) => [s.id, s.nom] as const)));
}

export function correspond(e: Exercice, f: Filtres, noms: ReadonlyMap<string, string>): boolean {
  if (f.categories.size && !e.categories.some((c) => f.categories.has(c))) return false;
  if (f.themes.size && !e.themes.some((t) => f.themes.has(t))) return false;
  const q = sansAccent(f.recherche.trim());
  if (q) {
    const texte = [e.nom, ...e.themes.map((t) => noms.get(t) ?? t), e.terrain ?? "", texteMateriel(compterMateriel(e.schema), e.materielManuel)].join(" ");
    if (!sansAccent(texte).includes(q)) return false;
  }
  return true;
}

export const filtresActifs = (f: Filtres): boolean => f.categories.size > 0 || f.themes.size > 0 || f.recherche.trim() !== "";

/** "U16-U17 a Seniors" quand plus de deux categories, sinon la liste. */
export function resumeCategories(categories: readonly string[]): string {
  return categories.length > 2 ? `${categories[0]} à ${categories[categories.length - 1]}` : categories.join(" · ");
}
