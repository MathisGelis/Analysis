// src/features/shell/lib/historique.ts
//
// Pile des pages visitees dans l'onglet (adresse + parametres, jamais un nom : les recherches se font en POST), pour que la
// fleche « Retour » d'une fiche ramene a la page d'ou l'on vient (recherche, effectif, comparateur, club...) et non a une page fixe.
// Fonctions pures ; le stockage est dans SuiviNavigation (sessionStorage, efface a la deconnexion).

export const CLE_HISTORIQUE = "fa:navigation:v1";
const TAILLE_MAX = 30;

/** La pile apres une navigation vers `url` : un retour en arriere depile, un nouvel ecran empile, un rechargement ne change rien. */
export function empiler(pile: readonly string[], url: string): string[] {
  if (pile[pile.length - 1] === url) return [...pile];
  if (pile.length >= 2 && pile[pile.length - 2] === url) return pile.slice(0, -1);
  return [...pile, url].slice(-TAILLE_MAX);
}

/** La page d'ou l'on vient : l'avant-derniere de la pile, sauf si c'est la page courante elle-meme. */
export function precedente(pile: readonly string[], courante: string): string | null {
  const p = pile[pile.length - 1] === courante ? pile[pile.length - 2] : pile[pile.length - 1];
  return p && p !== courante ? p : null;
}

const CHEMINS: [RegExp, string][] = [
  [/^\/recherche(\/|$)/, "à la recherche"],
  [/^\/effectif(\/|$)/, "à l'effectif"],
  [/^\/comparateur(\/|$)/, "au comparateur"],
  [/^\/club\/[^/]+\/scouting/, "au scouting du club"],
  [/^\/club\//, "à la fiche du club"],
  [/^\/rapports\/equipe\//, "à l'analyse d'équipe"],
  [/^\/rapports\/prematch\//, "au pré-match"],
  [/^\/rapports(\/|$)/, "aux rapports"],
  [/^\/matchs\/[^/]+/, "au match"],
  [/^\/matchs(\/|$)/, "aux matchs"],
  [/^\/joueur\//, "à la fiche du joueur"],
  [/^\/coachs?(\/|$)/, "à l'entraîneur"],
  [/^\/arbitres\/[^/]+/, "à l'arbitre"],
  [/^\/arbitres(\/|$)/, "aux arbitres"],
  [/^\/classement(\/|$)/, "au classement"],
  [/^\/medical(\/|$)/, "au suivi médical"],
  [/^\/calendrier(\/|$)/, "au calendrier"],
  [/^\/mon-club(\/|$)|^\/$/, "au tableau de bord"],
];

/** « à la recherche », « à l'effectif »... pour « Retour … » ; null si la page n'a pas de nom connu (on garde alors le repli). */
export function libelleRetour(url: string): string | null {
  const chemin = url.split("?")[0];
  return CHEMINS.find(([re]) => re.test(chemin))?.[1] ?? null;
}
