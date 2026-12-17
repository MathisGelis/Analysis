// src/features/transparence/lib/scores.ts
//
// Registre unique des chiffres calcules par l'application : pour chacun, ce qu'il veut dire, comment il est obtenu,
// d'ou viennent les donnees (provenance) et ses limites. Les boutons d'information et la page publique
// /transparence-scores lisent ce registre : un seul endroit a tenir a jour quand une formule change.

/** officielle : feuilles de match ; saisie : entree par le staff ; estimation : calculee par l'application. */
export type Provenance = "officielle" | "saisie" | "estimation";

export const LIBELLE_PROVENANCE: Record<Provenance, string> = {
  officielle: "Officielle",
  saisie: "Saisie",
  estimation: "Estimation",
};

export const DETAIL_PROVENANCE: Record<Provenance, string> = {
  officielle: "Donnée issue des feuilles de match officielles.",
  saisie: "Donnée saisie par le staff.",
  estimation: "Calcul de l'application : une aide, jamais une vérité objective.",
};

export interface ScoreInfo {
  id: string;
  libelle: string;
  provenance: Provenance;
  /** Ce que le chiffre dit, en une ou deux phrases simples. */
  explication: string;
  /** Comment il est calculé. */
  methode: string;
  /** Ce qu'il ne dit pas, et comment l'utiliser. */
  limites: string;
}

export const SCORES: readonly ScoreInfo[] = [
  {
    id: "fatigue",
    libelle: "Fatigue",
    provenance: "estimation",
    explication: "Un score de 0 (frais) à 100 (surcharge) qui résume la charge récente d'un joueur.",
    methode:
      "Quatre facteurs pondérés : charge de la semaine par rapport à la moyenne des 4 dernières semaines (40 %), effort résiduel des derniers jours (30 %), minutes jouées sur 7 et 14 jours (20 %), vulnérabilité : blessures passées, reprise récente, âge (10 %). Séances et matchs comptent ; sans séance connue, le score repose sur les matchs seuls et est marqué « estimation ».",
    limites:
      "Il ne mesure ni la douleur ni l'état médical. Il ne remplace ni l'avis du joueur, ni celui du staff médical. Sans donnée sur 28 jours, aucun score n'est affiché.",
  },
  {
    id: "acwr",
    libelle: "Charge relative (ACWR)",
    provenance: "estimation",
    explication: "Compare la charge des 7 derniers jours à la charge hebdomadaire moyenne des 28 derniers jours.",
    methode:
      "Charge des 7 jours divisée par la moyenne hebdomadaire sur 28 jours. Une séance vaut durée × effort ressenti ; un match vaut minutes jouées × 7,5. Zone habituelle : 0,8 à 1,3 ; au-delà de 1,5, le risque de blessure augmente dans la littérature.",
    limites: "Affiché seulement avec au moins 2 semaines d'historique. L'effort ressenti dépend de ce que le staff a saisi.",
  },
  {
    id: "note",
    libelle: "Note indicative",
    provenance: "estimation",
    explication: "Un repère de 0 à 10 construit uniquement avec le temps de jeu et les cartons rouges.",
    methode: "5,5 + 0,04 par match joué − 0,5 par carton rouge, arrondi au dixième.",
    limites:
      "Ce n'est pas un jugement sur la qualité du joueur : elle ne regarde ni le poste, ni les actions de jeu. Elle n'est visible que pour les joueurs de ton club.",
  },
  {
    id: "discipline",
    libelle: "Indice de discipline",
    provenance: "estimation",
    explication: "De 0 à 100 : plus il est haut, moins le joueur a de cartons.",
    methode: "100 − 8 × (cartons jaunes + 3 × cartons rouges), plancher à 0.",
    limites: "Il compte les cartons de la feuille de match, sans tenir compte du poste ni du nombre de matchs. Visible seulement pour ton club.",
  },
  {
    id: "xg",
    libelle: "xG (buts attendus)",
    provenance: "estimation",
    explication: "La probabilité qu'un tir devienne un but, d'après sa position et son contexte.",
    methode:
      "Modèle statistique à partir de la distance et de l'angle de tir, ajusté selon le contexte (pied, tête, action…) et un facteur de calibrage par club compris entre 0,7 et 1,3. Les xG d'un match sont additionnés.",
    limites:
      "Il dépend de la zone saisie par le staff. Sur peu de tirs, l'écart avec les buts réels est normal : il ne prouve ni un talent ni un manque de talent.",
  },
  {
    id: "buts-moins-xg",
    libelle: "Buts moins xG",
    provenance: "estimation",
    explication: "L'écart entre les buts marqués et les buts attendus : positif = plus efficace que ses occasions ne le prévoyaient.",
    methode: "Buts marqués − somme des xG des tirs.",
    limites: "Sur un petit nombre de tirs, il varie surtout avec la chance.",
  },
  {
    id: "compo-probable",
    libelle: "Onze probable",
    provenance: "estimation",
    explication: "Une proposition du onze qu'un adversaire alignera probablement.",
    methode:
      "Les joueurs qui commencent le plus souvent sur les derniers matchs des feuilles de match, ou la chance de commencer prédite par le modèle d'IA actif quand il existe (la source est indiquée). Les joueurs expulsés au dernier match sont retirés.",
    limites: "Une prédiction : elle ne connaît ni les blessures non saisies, ni le choix de l'entraîneur. Aide à la décision, non contraignante.",
  },
  {
    id: "systeme-probable",
    libelle: "Système de jeu probable",
    provenance: "estimation",
    explication: "Le dispositif (4-4-2, 4-3-3…) que l'adversaire utilisera probablement.",
    methode:
      "Parmi les 8 derniers matchs où le système a été saisi, le système le plus fréquent, le match le plus récent pesant le plus. Fiabilité : faible sous 3 matchs, moyenne à 3 ou 4, bonne à partir de 5.",
    limites: "Les feuilles de match n'indiquent pas le dispositif : il repose sur les saisies du staff. Sans saisie, aucune prédiction.",
  },
  {
    id: "projection",
    libelle: "Projection du résultat",
    provenance: "estimation",
    explication: "Les chances de victoire, de nul et de défaite d'un match, avec le score le plus probable.",
    methode:
      "Modèle de Poisson : les moyennes de buts marqués et encaissés des deux équipes donnent la probabilité de chaque score. Quand un modèle d'IA actif a appris sur les résultats passés, c'est lui qui propose le score. Sans assez de matchs, aucune projection n'est affichée.",
    limites: "Le football est incertain : une probabilité de 60 % se trompe 4 fois sur 10. Aide à la décision, non contraignante.",
  },
  {
    id: "danger",
    libelle: "Score de danger",
    provenance: "estimation",
    explication: "Un repère de 0 à 100 sur la menace offensive d'une équipe d'après ses résultats récents.",
    methode:
      "Part de 40, puis ajoute les buts marqués (+15 par but et par match), la stabilité du onze, la fraîcheur des titulaires types (ton club seulement), retire 5 par but encaissé et par match et ajoute 2 par victoire.",
    limites: "Il résume des résultats passés : il ne dit ni la qualité du jeu ni ce qui se passera. Aide à la préparation, non contraignante.",
  },
  {
    id: "chaos",
    libelle: "Score de chaos",
    provenance: "estimation",
    explication: "Un repère de 0 à 100 sur l'instabilité d'une équipe : onze qui change, résultats irréguliers, changements précoces.",
    methode: "45 % instabilité du onze, 35 % irrégularité des points d'un match à l'autre, 20 % part de changements avant la 60e minute.",
    limites: "Sur peu de matchs, il bouge beaucoup. Il décrit une équipe, jamais un joueur.",
  },
  {
    id: "impact",
    libelle: "Joueurs clés et impact sur les points",
    provenance: "estimation",
    explication: "Compare les points obtenus par l'équipe avec et sans un joueur, parmi ses titulaires réguliers.",
    methode:
      "Pour chaque titulaire ayant joué au moins la moitié des matchs, points moyens de l'équipe quand il joue moins points moyens quand il est absent, pondérés. Les cinq plus hauts sont les « joueurs clés ».",
    limites:
      "C'est une corrélation sur peu de matchs, pas un jugement sur le joueur : adversaires, blessures et hasard pèsent autant. À utiliser pour poser une question au staff, jamais comme une conclusion.",
  },
  {
    id: "comparateur",
    libelle: "Rang du comparateur",
    provenance: "estimation",
    explication: "La position d'un joueur par rapport aux autres joueurs du même poste.",
    methode: "Percentile parmi les joueurs du même poste de la ligue ayant au moins 270 minutes, sur des statistiques ramenées à 90 minutes.",
    limites: "Il compare des chiffres, pas des joueurs : niveau de l'équipe, rôle et temps de jeu changent la lecture.",
  },
  {
    id: "fiabilite",
    libelle: "Fiabilité d'une analyse",
    provenance: "estimation",
    explication: "Indique si l'analyse repose sur assez de matchs pour être prise au sérieux.",
    methode: "Selon le nombre de matchs ou d'observations utilisés : peu = faible, assez = moyenne, beaucoup = bonne.",
    limites: "Une fiabilité « bonne » ne veut pas dire « certaine ».",
  },
];

export function scoreParId(id: string): ScoreInfo {
  const s = SCORES.find((x) => x.id === id);
  if (!s) throw new Error(`Score inconnu : ${id}`);
  return s;
}
