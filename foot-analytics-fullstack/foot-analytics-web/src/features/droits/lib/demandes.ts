// src/features/droits/lib/demandes.ts
//
// Vocabulaire du registre des demandes de droits et des signalements d'erreur (le meme que l'API). Fonctions pures.

export const TYPES_DEMANDE: { id: string; libelle: string }[] = [
  { id: "acces", libelle: "Accès" },
  { id: "rectification", libelle: "Rectification" },
  { id: "effacement", libelle: "Effacement" },
  { id: "opposition", libelle: "Opposition" },
  { id: "contestation", libelle: "Contestation d'un calcul" },
];

export const OBJETS_DEMANDE: { id: string; libelle: string }[] = [
  { id: "joueur", libelle: "Joueur" },
  { id: "compte", libelle: "Compte" },
  { id: "score", libelle: "Score ou prédiction" },
  { id: "feuille-match", libelle: "Feuille de match" },
  { id: "autre", libelle: "Autre" },
];

export const CATEGORIES_SIGNALEMENT: { id: string; libelle: string }[] = [
  { id: "identite", libelle: "Identité (nom, prénom)" },
  { id: "poste", libelle: "Poste" },
  { id: "statistiques", libelle: "Statistiques de match" },
  { id: "cartons", libelle: "Cartons" },
  { id: "score", libelle: "Un score ou une estimation" },
  { id: "autre", libelle: "Autre" },
];

export const STATUTS_DEMANDE: { id: string; libelle: string }[] = [
  { id: "recue", libelle: "Reçue" },
  { id: "en_cours", libelle: "En cours" },
  { id: "traitee", libelle: "Traitée" },
  { id: "refusee", libelle: "Refusée" },
];

const libelle = (liste: { id: string; libelle: string }[], id: string): string => liste.find((x) => x.id === id)?.libelle ?? id;
export const libelleType = (id: string): string => (id === "signalement" ? "Signalement du staff" : libelle(TYPES_DEMANDE, id));
export const libelleObjet = (id: string): string => libelle(OBJETS_DEMANDE, id);
export const libelleStatut = (id: string): string => libelle(STATUTS_DEMANDE, id);
export const libelleCategorie = (id: string): string => libelle(CATEGORIES_SIGNALEMENT, id);
export const estTerminee = (statut: string): boolean => statut === "traitee" || statut === "refusee";

/** Jours restants avant l'echeance (negatif : en retard), au jour pres. */
export function joursRestants(echeance: string, maintenant = new Date()): number {
  return Math.ceil((new Date(echeance).getTime() - maintenant.getTime()) / 86_400_000);
}
