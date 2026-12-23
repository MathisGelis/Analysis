// src/features/equipes/equipes-suivies.ts
//
// Une equipe est SUIVIE par son club des qu'un joueur y est rattache (accueil d'un nouveau club, ou ajout a l'effectif). Les joueurs
// decouverts ensuite sur ses feuilles la rejoignent d'eux-memes : sans rattachement, ni suivi medical ni presences. Fonctions pures.

import { empreinteEquipe, niveauEquipe } from "@/features/acces/contexte-acces";

type EquipeMin = Parameters<typeof empreinteEquipe>[0] & Parameters<typeof niveauEquipe>[0] & { id: string };
interface FicheMin {
  clubId?: string | null;
  equipesAttachees?: string[] | null;
}

/** La meme equipe d'une saison a l'autre : categorie et division, a defaut competition et poule. */
const cle = (e: EquipeMin) => niveauEquipe(e) ?? empreinteEquipe(e);

/** Les identifiants des equipes suivies, saisons precedentes et suivantes du meme niveau comprises. */
export function equipesSuivies(equipes: readonly EquipeMin[], fiches: readonly FicheMin[]): Map<string, EquipeMin> {
  const parId = new Map(equipes.map((e) => [e.id, e]));
  const cles = new Set<string>();
  for (const f of fiches)
    for (const id of f.equipesAttachees ?? []) {
      const e = parId.get(id);
      if (e && e.clubId === f.clubId) cles.add(cle(e));
    }
  return new Map(equipes.filter((e) => cles.has(cle(e))).map((e) => [e.id, e]));
}

/**
 * Les rattachements d'une fiche : ceux du staff tels quels, y compris « aucun » (liste vide : le staff l'a detache, on n'y revient pas).
 * A un joueur jamais rattache (null), les equipes suivies de son club ou il a joue.
 */
export function rattachements(
  fiche: FicheMin | null | undefined | "",
  clubId: string,
  equipesJouees: readonly string[],
  suivies: ReadonlyMap<string, EquipeMin>,
): string[] | null {
  const actuels = (fiche || null)?.equipesAttachees ?? null;
  if (actuels) return actuels;
  const siennes = equipesJouees.filter((id) => suivies.get(id)?.clubId === clubId);
  return siennes.length ? siennes : null;
}
