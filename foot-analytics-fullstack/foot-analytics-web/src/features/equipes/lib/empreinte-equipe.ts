// src/features/equipes/lib/empreinte-equipe.ts
//
// Regles d'identite entre equipes, partagees par le middleware, les pages
// serveur et le switcher. Fonctions pures, sans dependance Next : utilisables
// cote client, serveur et edge.
//
// Trois notions distinctes :
//  - empreinte      : "meme equipe d'une saison a l'autre" (club + categorie
//                     + competition + poule). Une equipe clonee sur une
//                     nouvelle saison garde la meme empreinte.
//  - championnat    : "meme competition sur la meme saison" (saison +
//                     competition + poule), quel que soit le club.
//  - equivalence    : version plus tolerante de l'empreinte, utilisee pour
//                     retrouver mon equipe sur une autre saison quand la
//                     montee/descente a change la division.

import type { Equipe } from "@/shared/lib/types";

/** Empreinte stable d'une equipe, independante de la saison. */
export function empreinteEquipe(e: Pick<Equipe, "clubId" | "categorie" | "competitionLibelle" | "poule">): string {
  return `${e.clubId}|${e.categorie ?? ""}|${e.competitionLibelle ?? ""}|${e.poule ?? ""}`;
}

/** Deux equipes jouent-elles dans le meme championnat (meme saison, competition, poule) ? */
export function memeChampionnat(
  a: Pick<Equipe, "saisonId" | "competitionLibelle" | "poule">,
  b: Pick<Equipe, "saisonId" | "competitionLibelle" | "poule">,
): boolean {
  return (a.saisonId ?? null) === (b.saisonId ?? null)
    && (a.competitionLibelle ?? null) === (b.competitionLibelle ?? null)
    && (a.poule ?? null) === (b.poule ?? null);
}

/**
 * Equipe de COUPE ou de rencontres hors championnat (coupe, challenge, amical, tournoi). L'import des feuilles de match cree
 * une equipe par competition : un club a donc, a cote de sa poule, des equipes "Seniors Coupe..." de la meme categorie. Elles
 * n'ont ni classement ni poule : on ne les prend jamais pour "mon equipe" quand une equipe de championnat existe.
 */
export function estEquipeDeCoupe(e: Pick<Equipe, "competitionLibelle"> & { nom?: string | null }): boolean {
  return /\b(coupe|challenge|amical|amicaux|tournoi|trophee)\b/i.test(e.competitionLibelle ?? e.nom ?? "");
}

/**
 * Proximite de `candidate` avec `reference` (la meme equipe vue sur une autre saison), 0 = pas la meme equipe.
 * Meme club obligatoire ; une equipe de coupe ne correspond jamais a une equipe de championnat (et inversement).
 * Plus le score est haut, plus l'equipe est la meme : meme competition (et poule) > meme niveau (categorie + division, la
 * poule changeant d'une saison a l'autre) > meme categorie.
 */
export function affiniteEquipe(
  candidate: Pick<Equipe, "clubId" | "categorie" | "division" | "competitionLibelle" | "poule"> & { nom?: string | null },
  reference: Pick<Equipe, "clubId" | "categorie" | "division" | "competitionLibelle" | "poule"> & { nom?: string | null },
): number {
  if (candidate.clubId !== reference.clubId) return 0;
  if (estEquipeDeCoupe(candidate) !== estEquipeDeCoupe(reference)) return 0;
  const memeCategorie = (candidate.categorie ?? null) === (reference.categorie ?? null);
  const memeCompetition = (candidate.competitionLibelle ?? null) === (reference.competitionLibelle ?? null);
  const memePoule = (candidate.poule ?? null) === (reference.poule ?? null);
  if (!memeCategorie && !(memeCompetition && memePoule)) return 0;
  const meme = (a: string | null | undefined, b: string | null | undefined) => !!a && a.toLowerCase() === (b ?? "").toLowerCase();
  let score = 1;
  if (memeCategorie) score += 2;
  if (memeCategorie && meme(candidate.division, reference.division)) score += 4;
  if (memeCompetition && reference.competitionLibelle) score += 8;
  if (memePoule && reference.poule) score += 1;
  return score;
}

/**
 * `candidate` est-elle l'equivalent de `reference` sur une autre saison ? Meme club, meme categorie OU meme competition +
 * poule (la categorie seule suffit apres une montee/descente, qui change competition et poule) ; jamais une coupe pour une poule.
 */
export function equipeEquivalente(
  candidate: Pick<Equipe, "clubId" | "categorie" | "division" | "competitionLibelle" | "poule"> & { nom?: string | null },
  reference: Pick<Equipe, "clubId" | "categorie" | "division" | "competitionLibelle" | "poule"> & { nom?: string | null },
): boolean {
  return affiniteEquipe(candidate, reference) > 0;
}

/** Parmi `candidates` (equipes d'une saison), la plus proche de `reference` ; null si aucune n'est equivalente. A egalite : la premiere. */
export function meilleurEquivalent<E extends Pick<Equipe, "clubId" | "categorie" | "division" | "competitionLibelle" | "poule"> & { nom?: string | null }>(
  candidates: readonly E[],
  reference: Pick<Equipe, "clubId" | "categorie" | "division" | "competitionLibelle" | "poule"> & { nom?: string | null },
): E | null {
  let meilleur: E | null = null;
  let max = 0;
  for (const c of candidates) {
    const score = affiniteEquipe(c, reference);
    if (score > max) { meilleur = c; max = score; }
  }
  return meilleur;
}

/**
 * Ordre des equipes d'un club pour un choix par defaut ou une liste : les equipes de championnat (celles qui ont une division)
 * avant les autres, les coupes en dernier ; a egalite l'ordre d'origine est conserve.
 */
export function trierEquipes<E extends Pick<Equipe, "competitionLibelle" | "division"> & { nom?: string | null }>(equipes: readonly E[]): E[] {
  const rang = (e: E) => (estEquipeDeCoupe(e) ? 2 : e.division ? 0 : 1);
  return equipes.map((e, i) => ({ e, i })).sort((a, b) => rang(a.e) - rang(b.e) || a.i - b.i).map((x) => x.e);
}

/** L'equipe a prendre faute de mieux dans une liste : la premiere equipe de championnat, a defaut la premiere. */
export const equipeParDefautDe = <E extends Pick<Equipe, "competitionLibelle" | "division"> & { nom?: string | null }>(equipes: readonly E[]): E | null =>
  trierEquipes(equipes)[0] ?? null;

/**
 * "Niveau" d'une equipe : club + categorie + division, SANS la poule. Une equipe
 * garde son niveau quand la poule change d'une saison a l'autre (Seniors D2 poule
 * C puis poule A). Null si categorie ou division manque : on ne devine pas.
 */
export function niveauEquipe(
  e: Pick<Equipe, "clubId" | "categorie" | "division">,
): string | null {
  return e.categorie && e.division ? `${e.clubId}|${e.categorie}|${e.division}` : null;
}
