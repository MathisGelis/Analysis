// src/features/demandes-droits/referentiel-demandes.ts
//
// Vocabulaire ferme du registre des demandes d'exercice de droits : aucune saisie libre, donc aucune donnee personnelle
// ecrite par mégarde. Un compte du staff peut SIGNALER une erreur ; l'administrateur enregistre et traite les demandes
// des personnes (joueurs, parents) recues par e-mail.

export const TYPES_DEMANDE = ["acces", "rectification", "effacement", "opposition", "contestation", "signalement"] as const;
export type TypeDemande = (typeof TYPES_DEMANDE)[number];

export const OBJETS_DEMANDE = ["joueur", "compte", "score", "feuille-match", "autre"] as const;
export type ObjetDemande = (typeof OBJETS_DEMANDE)[number];

export const STATUTS_DEMANDE = ["recue", "en_cours", "traitee", "refusee"] as const;
export type StatutDemande = (typeof STATUTS_DEMANDE)[number];

/** Ce que le staff peut signaler sur un joueur : une categorie, pas un texte. */
export const CATEGORIES_SIGNALEMENT = ["identite", "poste", "statistiques", "cartons", "score", "autre"] as const;
export type CategorieSignalement = (typeof CATEGORIES_SIGNALEMENT)[number];

/** Delai de reponse : un mois (RGPD, art. 12). */
export const DELAI_REPONSE_JOURS = 30;

export const estTerminee = (s: StatutDemande): boolean => s === "traitee" || s === "refusee";

/** Echeance : date de reception + 30 jours, au format ISO 8601 (UTC). */
export function echeanceDepuis(recueLe: Date): string {
  return new Date(recueLe.getTime() + DELAI_REPONSE_JOURS * 86_400_000).toISOString();
}

export const enRetard = (echeance: string, statut: StatutDemande, maintenant = new Date()): boolean =>
  !estTerminee(statut) && echeance < maintenant.toISOString();
