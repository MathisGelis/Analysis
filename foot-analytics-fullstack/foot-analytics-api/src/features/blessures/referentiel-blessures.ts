// src/features/blessures/referentiel-blessures.ts
//
// Ce qu'on peut noter d'une blessure : une zone du corps, une gravite, un statut, des dates. Pas de diagnostic ni de texte libre :
// l'application suit la DISPONIBILITE sportive d'un joueur, elle ne tient pas un dossier medical (minimisation des donnees de sante).

/** Les zones proposees (cote gauche ou droit quand il compte). Pas de structure anatomique qui vaille diagnostic (ligament, menisque...). */
export const ZONES_CORPS: readonly string[] = [
  "Tete",
  "Cou",
  "Epaule gauche",
  "Epaule droite",
  "Torse",
  "Dos",
  "Cotes",
  "Abdomen",
  "Bras gauche",
  "Bras droit",
  "Coude gauche",
  "Coude droit",
  "Poignet gauche",
  "Poignet droit",
  "Main gauche",
  "Main droite",
  "Hanche gauche",
  "Hanche droite",
  "Bassin",
  "Aine",
  "Cuisse gauche",
  "Cuisse droite",
  "Ischio-jambier gauche",
  "Ischio-jambier droit",
  "Quadriceps gauche",
  "Quadriceps droit",
  "Adducteurs",
  "Genou gauche",
  "Genou droit",
  "Mollet gauche",
  "Mollet droit",
  "Tibia gauche",
  "Tibia droit",
  "Cheville gauche",
  "Cheville droite",
  "Pied gauche",
  "Pied droit",
  "Talon gauche",
  "Talon droit",
];

/** La zone sans le cote (« Genou ») : acceptee aussi, pour les donnees saisies avant que le cote soit demande. */
const sansCote = (z: string) => z.replace(/ (gauche|droite|droit)$/, "");
export const ZONES_ACCEPTEES: readonly string[] = [...new Set([...ZONES_CORPS, ...ZONES_CORPS.map(sansCote)])];

export const GRAVITES: readonly string[] = ["Legere", "Moyenne", "Grave"];

/** Les statuts qu'un compte peut saisir ; « Suspendu » n'est cree que par l'application (cartons), jamais saisi. */
export const STATUTS_SAISIS: readonly string[] = ["Indisponible", "Reprise", "Retabli"];

/** Les roles qui voient la zone et la gravite d'une blessure ; les autres comptes du club n'en voient que la disponibilite. */
export const ROLES_DETAIL_MEDICAL: readonly string[] = ["admin", "referent"];
