// src/features/presentation/lib/perspective.ts
//
// Projection du terrain vu depuis derriere notre but : (large, long) en metres vers un point de l'image. Fonctions pures.

export interface Vue {
  largeur: number;
  hauteur: number;
  /** Hauteur de l'horizon dans l'image. */
  horizon: number;
  /** Axe du terrain dans l'image. */
  centre: number;
  /** Distance entre l'oeil et la ligne de but, en metres. */
  recul: number;
}

const HAUTEUR_OEIL = 15;
const DEMI_LARGEUR = 34;

/** Pixels par metre a une distance donnee ; la ligne de but tombe juste sous le bas de l'image. */
export function echelle(vue: Vue, long: number): number {
  const k = ((vue.hauteur * 1.04 - vue.horizon) * vue.recul) / HAUTEUR_OEIL;
  return k / (long + vue.recul);
}

export function projeter(vue: Vue, large: number, long: number): [number, number] {
  const e = echelle(vue, long);
  return [arrondi(vue.centre + (large - DEMI_LARGEUR) * e), arrondi(vue.horizon + HAUTEUR_OEIL * e)];
}

/** Suite de points au format d'un attribut SVG `points`. */
export const tracer = (vue: Vue, points: readonly (readonly [number, number])[]): string =>
  points.map(([large, long]) => projeter(vue, large, long).join(",")).join(" ");

/** Arc de cercle au sol, en points du terrain (angles en radians, 0 = vers la droite). */
export function arc(large: number, long: number, rayon: number, debut: number, fin: number, pas = 32): [number, number][] {
  return Array.from({ length: pas + 1 }, (_, i) => {
    const a = debut + ((fin - debut) * i) / pas;
    return [large + rayon * Math.cos(a), long + rayon * Math.sin(a)];
  });
}

export const arrondi = (v: number): number => Math.round(v * 10) / 10;
