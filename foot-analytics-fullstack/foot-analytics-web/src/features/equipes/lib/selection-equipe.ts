// Selection "equipe + saison" TOUJOURS valide, pure, partagee par le middleware (edge) et le selecteur.
// Les cookies ownEquipeId / ownSaisonId survivent a la base (equipe supprimee ou fusionnee, changement de club,
// permissions restreintes) : un cookie perime ne doit jamais donner une selection vide tant que le club a une equipe.

import type { Equipe, Saison } from "@/shared/lib/types";

import { equipeParDefautDe, meilleurEquivalent } from "./empreinte-equipe";

export interface SelectionEquipe {
  /** null uniquement si le club n'a aucune equipe (autorisee). */
  equipe: Equipe | null;
  saisonId: string | null;
  /** Les cookies d'origine ne disaient pas la meme chose : a reecrire. */
  corrigee: boolean;
}

/**
 * Ordre : equipe du cookie si elle colle a la saison du cookie ; sinon equivalent (ou premiere equipe) sur la saison
 * du cookie ; sinon l'equipe du cookie avec SA saison ; sinon premiere equipe de la saison active, puis la plus recente.
 */
export function selectionValide(args: {
  equipes: Equipe[];
  saisons: Saison[];
  equipeId?: string | null;
  saisonId?: string | null;
}): SelectionEquipe {
  const { equipes, saisons } = args;
  const eqCookie = args.equipeId ? equipes.find((e) => e.id === args.equipeId) ?? null : null;
  const saisonCookie = args.saisonId ? saisons.find((s) => s.id === args.saisonId) ?? null : null;

  const finaliser = (equipe: Equipe | null, saisonId: string | null): SelectionEquipe => ({
    equipe, saisonId,
    corrigee: (equipe?.id ?? null) !== (args.equipeId ?? null) || saisonId !== (args.saisonId ?? null),
  });

  if (equipes.length === 0) return finaliser(null, saisonCookie?.id ?? null);

  const dansSaison = (saisonId: string) => equipes.filter((e) => e.saisonId === saisonId);

  if (eqCookie && (!saisonCookie || eqCookie.saisonId === saisonCookie.id)) {
    return finaliser(eqCookie, eqCookie.saisonId ?? saisonCookie?.id ?? null);
  }

  if (saisonCookie) {
    const candidates = dansSaison(saisonCookie.id);
    if (candidates.length > 0) {
      const choisie = (eqCookie ? meilleurEquivalent(candidates, eqCookie) : null) ?? equipeParDefautDe(candidates)!;
      return finaliser(choisie, saisonCookie.id);
    }
    if (eqCookie) return finaliser(eqCookie, eqCookie.saisonId ?? null);
  }

  const parRecence = [...saisons].sort((a, b) => b.anneeDebut - a.anneeDebut);
  const active = saisons.find((s) => s.actif);
  for (const s of [active, ...parRecence]) {
    if (!s) continue;
    const candidates = dansSaison(s.id);
    if (candidates.length > 0) return finaliser(equipeParDefautDe(candidates)!, s.id);
  }
  const premiere = equipeParDefautDe(equipes)!;
  return finaliser(premiere, premiere.saisonId ?? null);
}
