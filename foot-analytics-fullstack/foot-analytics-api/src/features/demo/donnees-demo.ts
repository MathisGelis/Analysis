// src/features/demo/donnees-demo.ts
//
// Le club de demonstration : clubs, joueurs et resultats sont TOUS inventes. Jamais un vrai club ni une vraie personne ici.

export interface ClubDemo {
  id: string;
  /** Numero d'affiliation invente, a six chiffres comme sur une feuille. */
  numeroFff: string;
  nom: string;
  abbr: string;
  ville: string;
  couleur: string;
  couleur2: string;
}

const club = (code: string, numeroFff: string, nom: string, ville: string, couleur: string, couleur2: string): ClubDemo => ({
  id: `demo-${code.toLowerCase()}`,
  numeroFff,
  nom,
  abbr: code,
  ville,
  couleur,
  couleur2,
});

/** L'ordre est celui des indices des calendriers ci-dessous. */
export const CLUBS_DEMO: readonly ClubDemo[] = [
  club("VAL", "999001", "Olympique Valdoise", "Valdoise", "#2f6fb0", "#f4f6f8"),
  club("APH", "999002", "AS Prairie-Haute", "Prairie-Haute", "#2f7d5b", "#f2f2ea"),
  club("FCP", "999003", "FC Pontclair", "Pontclair", "#c8452f", "#1c2430"),
  club("USM", "999004", "US Montrivage", "Montrivage", "#5b3f8c", "#e9c54a"),
  club("SRV", "999005", "SC Rochevielle", "Rochevielle", "#1f2a44", "#e08a2e"),
  club("ACF", "999006", "AS Combefleurie", "Combefleurie", "#b03a5b", "#f4f1ec"),
  club("DOR", "999007", "Entente Doréval", "Doréval", "#d9a521", "#22352a"),
  club("ESL", "999008", "Étoile Sud-Lac", "Sud-Lac", "#2a8c93", "#f3f5f4"),
  club("FCH", "999009", "FC Hautebrise", "Hautebrise", "#8a2f2f", "#e6e2d8"),
  club("UBL", "999010", "US Boislambert", "Boislambert", "#3d5a2a", "#f0d9a0"),
];

export const CLUB_DEMO = CLUBS_DEMO[0];

export interface PouleDemo {
  code: "S1" | "S2" | "U17";
  competition: string;
  poule: string;
  /** Suffixe de l'equipe sur la feuille ("Olympique Valdoise 2"). */
  suffixe: string;
  /** Clubs de la poule, par indice dans CLUBS_DEMO ; Valdoise en premier. */
  clubs: readonly number[];
  heure: string;
  /** Jours avant le dimanche de la journee. */
  avance: number;
  /** Scores par journee, dans l'ordre des rencontres de `calendrier` (domicile-exterieur). */
  scores: readonly string[];
}

export const POULES_DEMO: readonly PouleDemo[] = [
  {
    code: "S1",
    competition: "Seniors D2 / Phase Unique",
    poule: "C",
    suffixe: " 1",
    clubs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    heure: "15:00",
    avance: 0,
    // Apres 11 journees : Prairie-Haute 26 points, Valdoise 24, Pontclair 21, Sud-Lac 18.
    scores: [
      "4-0 0-2 0-2 1-1 1-1",
      "2-0 2-3 0-1 3-0 1-0",
      "1-2 1-0 1-1 0-1 1-0",
      "0-3 0-2 0-2 2-3 1-1",
      "0-3 4-0 3-1 4-2 1-3",
      "2-3 2-3 1-0 2-3 2-1",
      "2-1 1-0 1-1 1-2 1-2",
      "1-2 0-2 1-1 1-2 2-1",
      "2-1 1-1 2-0 0-1 1-1",
      "1-3 3-0 0-2 2-1 1-3",
      "2-0 4-2 2-1 1-1 1-0",
    ],
  },
  {
    code: "S2",
    competition: "Seniors D4 / Phase Unique",
    poule: "B",
    suffixe: " 2",
    clubs: [0, 2, 3, 5, 8, 9],
    heure: "13:00",
    avance: 0,
    scores: ["2-0 0-3 3-0", "1-2 1-3 1-0", "1-1 1-0 4-0", "0-1 0-2 0-2", "3-3 4-2 0-3", "0-1 2-1 1-3", "4-2 2-1 1-1", "4-3 1-0 1-0"],
  },
  {
    code: "U17",
    competition: "U17 D1 / Phase Unique",
    poule: "A",
    suffixe: " 1",
    clubs: [0, 1, 4, 6, 7, 8],
    heure: "16:30",
    avance: 1,
    scores: ["4-0 4-1 2-3", "4-1 0-1 1-3", "0-2 1-0 1-3", "1-2 0-0 3-2", "4-1 0-3 0-1", "1-1 2-1 1-2", "4-1 0-1 1-0", "1-1 0-1 1-0"],
  },
];

/** [numero habituel, nom, prenom, annee de naissance, pied, taille] : l'effectif de Valdoise 1. */
export const EFFECTIF_VALDOISE: readonly (readonly [number, string, string, number, "droit" | "gauche" | "ambidextre", number])[] = [
  [1, "Martel", "Hugo", 1997, "droit", 188],
  [2, "Chabert", "Rayan", 2001, "droit", 176],
  [3, "Lefort", "Adam", 2000, "gauche", 178],
  [4, "Morel", "Yanis", 1995, "droit", 185],
  [5, "Caron", "Victor", 1998, "droit", 187],
  [6, "Ferrand", "Lucas", 1996, "droit", 181],
  [7, "Haddad", "Sami", 2003, "gauche", 172],
  [8, "Vidal", "Noé", 1999, "ambidextre", 177],
  [9, "Diallo", "Malik", 2000, "droit", 184],
  [10, "Roux", "Enzo", 2002, "gauche", 174],
  [11, "Brun", "Mathéo", 2004, "droit", 175],
  [12, "Perrin", "Jules", 2005, "droit", 179],
  [13, "Benali", "Nassim", 2001, "gauche", 176],
  [14, "Garnier", "Théo", 1998, "droit", 183],
  [15, "Marchal", "Antoine", 1994, "droit", 180],
  [16, "Tessier", "Robin", 2003, "droit", 190],
  [17, "Koné", "Issa", 2002, "droit", 182],
  [18, "Aubry", "Simon", 1999, "gauche", 173],
];

/** Noms et prenoms tires au sort pour les autres effectifs. */
export const NOMS_DEMO =
  "Aubertin Bastide Blondel Bouvard Brisson Cadoret Carlier Chapuy Colmard Cordier Coste Daviot Delmas Desmarets Dulac Escoffier Fabre Fauvel Fontanel Gaillard Gaudry Gilbertot Granjon Grellier Guibert Hamelin Jacquin Jaubert Joubert Lacaze Lambelin Laroche Lavigne Lebrun Lemaire Loiseau Maillard Marcelin Massot Mercier Mounier Navarrin Noblet Pascalin Pelletier Picard Poncelet Quentin Ravel Renaudin Ricard Rolland Rousselin Sabatier Salvat Simonet Tavernier Thibault Vasseur Verdier Vernet Villard Traoré Camara Benoudi Mansouri Cissé Ferreiro Costa Lopéz Nowaki Petrović"
    .split(" ")
    // Le PDF d'exemple s'ecrit en latin-1.
    .map((n) => n.replace("ć", "c"));
export const PRENOMS_DEMO =
  "Aaron Achille Alban Alexis Anis Arthur Axel Baptiste Bilal Bryan Clément Corentin Damien Dorian Elias Émile Ethan Fabio Florent Gabin Gaspard Ibrahim Ilyes Ismaël Joachim Kévin Kylian Léandre Loïc Lorenzo Louis Maël Marius Mehdi Milan Nathan Nino Oscar Paul Quentin Raphaël Rémi Romain Samuel Sofiane Tom Tristan Ugo Valentin William Yoann Zacharie".split(
    " ",
  );

export const TERRAINS_DEMO = ["Stade municipal", "Stade des Tilleuls", "Complexe sportif du Moulin", "Stade de la Plaine"];
export const ARBITRES_DEMO = ["VALLIN Marc", "ORTEGAT Pierre", "SCHMITTEL Alain", "BERNADOU Karim", "LECOUVEY Denis", "MARANDEL Cyril"];

export const MOTIFS_JAUNES = [
  "Comportement antisportif",
  "Désapprobation en paroles ou en actes",
  "Enfreindre avec persistance les Lois du Jeu",
  "Retarder la reprise du jeu",
];
export const MOTIF_ROUGE = "Commet un acte de brutalité";

/** Les comptes ouverts par la demonstration ; les identifiants de connexion viennent de l'initiale et du nom. */
export const COMPTES_DEMO = [
  { id: "demo-referent", prenom: "Camille", nom: "Laurent", role: "referent", equipe: null },
  { id: "demo-educateur", prenom: "Dominique", nom: "Ferrer", role: "user", equipe: "S1" },
  { id: "demo-educateur-s2", prenom: "Andréa", nom: "Costa", role: "user", equipe: "S2" },
  { id: "demo-educateur-u17", prenom: "Sacha", nom: "Colin", role: "user", equipe: "U17" },
] as const;

/** Le prochain adversaire de Valdoise, et le match programme contre lui. */
export const ADVERSAIRE_DEMO = CLUBS_DEMO[7];
export const PROCHAIN_MATCH_DEMO = "demo-prochain-match";
