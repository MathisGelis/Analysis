// src/features/matchs/lib/feuille-terrain.ts
//
// Geometrie de la fiche match : ou placer les vingt-deux joueurs sur un seul terrain, et comment ranger les faits sur la frise.
// Fonctions pures.

import type { EvenementMatch } from "@/shared/lib/types";

export type CoteMatch = "dom" | "ext";

/** Les lignes d'un dispositif, gardien compris ; 4-4-2 quand il est absent ou illisible. */
export function lignesDuDispositif(formation: string | null | undefined): number[] {
  const lignes = (formation ?? "").split(/[-\s]+/).map(Number).filter((n) => n > 0);
  return [1, ...(lignes.length > 0 ? lignes : [4, 4, 2])];
}

/**
 * Place de chaque titulaire dans sa moitie de terrain. `profondeur` : 0 = sa ligne de but, 1 = la ligne mediane ; `largeur` : 0 a 1,
 * de sa gauche a sa droite. Un joueur au-dela du dispositif n'a pas de place.
 */
export function placesDuDispositif(formation: string | null | undefined): { profondeur: number; largeur: number }[] {
  const lignes = lignesDuDispositif(formation);
  return lignes.flatMap((nb, li) => {
    const profondeur = li === 0 ? 0.09 : 0.32 + (0.58 * (li - 1)) / Math.max(1, lignes.length - 2);
    return Array.from({ length: nb }, (_, i) => ({ profondeur, largeur: (i + 0.5) / nb }));
  });
}

export interface GroupeFaits { cle: string; cote: CoteMatch; minute: number; faits: EvenementMatch[] }

/** Deux cases de la frise ne se chevauchent pas si leurs minutes different au moins d'autant. */
export const ECART_MIN = 6;

/** Les faits de chaque equipe, regroupes quand ils sont trop proches pour tenir cote a cote. Un fait sans minute n'est pas sur la frise. */
export function groupesDeLaFrise(evenements: readonly EvenementMatch[]): GroupeFaits[] {
  const groupes: GroupeFaits[] = [];
  const tries = evenements.filter((e) => e.minute != null).sort((a, b) => a.minute - b.minute || (a.arret ?? 0) - (b.arret ?? 0));
  for (const cote of ["dom", "ext"] as const) {
    let courant: GroupeFaits | null = null;
    for (const e of tries.filter((x) => x.equipe === cote)) {
      if (!courant || e.minute - courant.minute >= ECART_MIN) {
        courant = { cle: `${cote}-${e.minute}`, cote, minute: e.minute, faits: [] };
        groupes.push(courant);
      }
      courant.faits.push(e);
    }
  }
  return groupes;
}

const POIDS: Record<EvenementMatch["type"], number> = { but: 5, carton: 3, carton_staff: 2, blessure: 2, remplacement: 1, carton_vert: 0 };

/** Le fait qui represente un groupe : un but d'abord, puis un rouge, un jaune, un changement. */
export function faitPrincipal(faits: readonly EvenementMatch[]): EvenementMatch {
  const poids = (e: EvenementMatch) => POIDS[e.type] + (e.type === "carton" && e.sousType === "rouge" ? 1 : 0);
  return faits.reduce((a, b) => (poids(b) > poids(a) ? b : a));
}

/** Un fait en toutes lettres. */
export function phraseFait(e: EvenementMatch): string {
  switch (e.type) {
    case "but": return `But de ${e.joueur}`;
    case "carton": return `Carton ${e.sousType} pour ${e.joueur}`;
    case "carton_staff": return `Carton ${e.sousType} pour le banc, ${e.joueur}`;
    case "carton_vert": return `Carton vert pour ${e.joueur}`;
    case "remplacement": return `${e.joueur2 ?? "?"} remplace ${e.joueur}`;
    default: return `Blessure de ${e.joueur}${e.sousType ? `, ${e.sousType}` : ""}`;
  }
}

export const minuteFait = (e: Pick<EvenementMatch, "minute" | "arret">): string => `${e.minute ?? "?"}${e.arret ? `+${e.arret}` : ""}′`;
