// src/features/presentation/lib/exemple.ts
//
// Donnees d'exemple de la page publique. TOUT est invente (clubs, joueurs, resultats) : jamais de vrai club ni de vraie personne ici.

export interface JoueurExemple {
  numero: number;
  nom: string;
  /** Position en metres : `long` depuis notre but (0 a 105), `large` depuis la touche gauche (0 a 68). */
  long: number;
  large: number;
}

export interface EquipeExemple {
  nom: string;
  points: number;
  /** Cinq derniers matchs, le plus recent d'abord. */
  forme: readonly ("V" | "N" | "D")[];
}

export const COULEURS = { maillot: "#2F6FB0", bords: "#F4F6F8" };
export const NOTRE_CLUB = "Olympique Valdoise";
export const ADVERSAIRE = "Étoile Sud-Lac";

export const ONZE: readonly JoueurExemple[] = [
  { numero: 1, nom: "Martel", long: 7, large: 34 },
  { numero: 2, nom: "Chabert", long: 24, large: 58 },
  { numero: 4, nom: "Morel", long: 21, large: 42 },
  { numero: 5, nom: "Caron", long: 21, large: 26 },
  { numero: 3, nom: "Lefort", long: 24, large: 10 },
  { numero: 6, nom: "Ferrand", long: 41, large: 52 },
  { numero: 8, nom: "Vidal", long: 38, large: 34 },
  { numero: 7, nom: "Haddad", long: 41, large: 16 },
  { numero: 10, nom: "Roux", long: 62, large: 53 },
  { numero: 9, nom: "Diallo", long: 66, large: 34 },
  { numero: 11, nom: "Brun", long: 62, large: 15 },
];

export const CLASSEMENT: readonly EquipeExemple[] = [
  { nom: "AS Prairie-Haute", points: 26, forme: ["V", "D", "V", "V", "N"] },
  { nom: NOTRE_CLUB, points: 24, forme: ["V", "V", "V", "V", "N"] },
  { nom: "FC Pontclair", points: 21, forme: ["V", "D", "V", "V", "N"] },
  { nom: ADVERSAIRE, points: 18, forme: ["N", "V", "D", "V", "D"] },
  { nom: "US Montrivage", points: 16, forme: ["D", "N", "V", "D", "V"] },
];

export const TEMPS_DE_JEU = [
  { nom: "Yanis Morel", minutes: 990 },
  { nom: "Adam Lefort", minutes: 975 },
  { nom: "Malik Diallo", minutes: 862 },
  { nom: "Mathéo Brun", minutes: 790 },
  { nom: "Nassim Benali", minutes: 436 },
  { nom: "Jules Perrin", minutes: 322 },
] as const;
export const MINUTES_POSSIBLES = 990;

export const BUTEURS = [
  { nom: "Malik Diallo", detail: "7 buts, 3 passes" },
  { nom: "Enzo Roux", detail: "5 buts, 4 passes" },
  { nom: "Lucas Ferrand", detail: "2 buts, 3 passes" },
  { nom: "Noé Vidal", detail: "2 buts, 2 passes" },
] as const;

export const CARTONS = [
  { nom: "Yanis Morel", jaunes: 2 },
  { nom: "Rayan Chabert", jaunes: 1 },
  { nom: "Malik Diallo", jaunes: 1 },
  { nom: "Sami Haddad", jaunes: 1 },
] as const;

/** Moyennes par match : nous, eux, et la valeur qui remplit la barre. */
export const COMPARATIF = [
  { titre: "Buts marqués", nous: 2, eux: 1.7, max: 2.5 },
  { titre: "Buts encaissés", nous: 1.2, eux: 1.5, max: 2.5 },
  { titre: "Points", nous: 2.2, eux: 1.6, max: 3 },
  { titre: "Cartons", nous: 0.8, eux: 1.9, max: 2.5 },
] as const;

export const SEANCE = [
  { nom: "Échauffement", duree: "15 min", detail: "Conservation à 6 contre 2" },
  { nom: "Sortie de balle", duree: "25 min", detail: "Relance face à deux attaquants" },
  { nom: "Jeu réduit", duree: "30 min", detail: "7 contre 7, deux touches" },
  { nom: "Retour au calme", duree: "15 min", detail: "Étirements" },
] as const;
