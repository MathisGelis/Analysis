// Qui peut ouvrir quelle page : une seule table, lue par la navigation (elle masque les entrees fermees) et par les pages
// (elles refusent l'URL tapee a la main). Saison passee : calendrier, entrainements, tactique, predictions et pre-match
// fermes ; administrateur seul : saisons et IA. Affichage seulement : le serveur applique les droits sur chaque donnee.

import type { ModeSaison } from "@/features/saisons/lib/saison-mode";

export type RestrictionPage = "saison-passee" | "admin";

export interface ContexteAccesPages {
  role?: string | null;
  /** Position de la saison choisie par rapport a la saison en cours. */
  mode: ModeSaison;
}

/** Pages fermees quand la saison choisie precede la saison en cours. */
export const PAGES_SAISON_EN_COURS: readonly string[] = ["/calendrier", "/entrainements", "/tactique", "/ia", "/rapports/prematch"];

/** Pages reservees a l'administrateur. */
export const PAGES_ADMIN: readonly string[] = ["/saisons", "/admin/ia", "/admin/journal"];

const sousChemin = (chemin: string, prefixe: string) => chemin === prefixe || chemin.startsWith(`${prefixe}/`);

/** Pourquoi cette page est fermee a ce compte, ou null si elle est ouverte. */
export function restrictionDe(chemin: string, ctx: ContexteAccesPages): RestrictionPage | null {
  if (PAGES_ADMIN.some((p) => sousChemin(chemin, p)) && ctx.role !== "admin") return "admin";
  if (ctx.mode === "passee" && PAGES_SAISON_EN_COURS.some((p) => sousChemin(chemin, p))) return "saison-passee";
  return null;
}

export const pageAccessible = (chemin: string, ctx: ContexteAccesPages): boolean => restrictionDe(chemin, ctx) === null;
