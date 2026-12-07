// src/features/classement/doublons-equipes.ts
//
// LE MEME CLUB EN DEUX EXEMPLAIRES dans un championnat : « SCOL » (le nom abrege d'une feuille de match) et « SC Ouest Lyonnais » (le nom
// du calendrier FFF) sont un seul club, mais l'ancien import a pu creer deux clubs, donc deux equipes, chacune avec une partie des matchs.
// Le classement predit les montrait chacun a sa place. On les regroupe ici, avec les memes regles que l'import (nom-club.ts) :
// meme nom une fois sans prefixe ni numero d'equipe, ou l'un est l'abrege de l'autre. Deux equipes qui se sont deja rencontrees ne sont
// jamais regroupees : un club ne joue pas contre lui-meme. Fonctions pures.

import { cleNomClub, estAbregeDe } from "@/features/clubs/nom-club";

export interface EquipeAFusionner {
  id: string;
  clubId: string;
  nomClub: string;
}
export interface RencontreSimple {
  dom: string;
  ext: string;
}

/** Deux noms de club designent-ils le meme club ? */
export const memeClub = (a: string, b: string): boolean => {
  const ca = cleNomClub(a),
    cb = cleNomClub(b);
  return (ca !== "" && ca === cb) || estAbregeDe(a, b) || estAbregeDe(b, a);
};

/**
 * Pour chaque equipe : l'equipe qui la represente (elle-meme sauf doublon). La representante est celle dont le nom est complet (le
 * doublon en est l'abrege), a defaut celle qui a le plus de matchs, a defaut la premiere par identifiant.
 */
export function representantes(equipes: readonly EquipeAFusionner[], rencontres: readonly RencontreSimple[]): Map<string, string> {
  const parent = new Map(equipes.map((e) => [e.id, e.id]));
  const racine = (id: string): string => {
    let x = id;
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  const matchs = new Map(equipes.map((e) => [e.id, rencontres.filter((r) => r.dom === e.id || r.ext === e.id).length]));
  const seRencontrent = (a: string, b: string) => rencontres.some((r) => (r.dom === a && r.ext === b) || (r.dom === b && r.ext === a));
  const trie = [...equipes].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = 0; i < trie.length; i++)
    for (let j = i + 1; j < trie.length; j++) {
      const a = trie[i],
        b = trie[j];
      if (a.clubId === b.clubId || !memeClub(a.nomClub, b.nomClub) || seRencontrent(racine(a.id), racine(b.id))) continue;
      // Les deux groupes ne doivent pas non plus s'etre rencontres entre membres.
      const groupeA = trie.filter((x) => racine(x.id) === racine(a.id)),
        groupeB = trie.filter((x) => racine(x.id) === racine(b.id));
      if (groupeA.some((x) => groupeB.some((y) => seRencontrent(x.id, y.id)))) continue;
      const choisie = [racine(a.id), racine(b.id)].map((id) => equipes.find((e) => e.id === id)!);
      const [x, y] = choisie;
      const complet = (u: EquipeAFusionner, v: EquipeAFusionner) => estAbregeDe(v.nomClub, u.nomClub);
      const gagnante = complet(x, y) ? x : complet(y, x) ? y : matchs.get(x.id)! >= matchs.get(y.id)! ? x : y;
      const perdante = gagnante === x ? y : x;
      parent.set(perdante.id, gagnante.id);
    }
  return new Map(equipes.map((e) => [e.id, racine(e.id)]));
}
