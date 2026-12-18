// src/features/droits/lib/droits.ts
//
// Textes et mise en forme de l'ecran des droits des personnes. Fonctions pures.

export type TypePersonne = "joueurs" | "comptes";

export const LIBELLE_BILAN: Record<string, string> = {
  fiche: "Fiche du joueur",
  blessures: "Blessures",
  notesApresMatch: "Notes d'après-match",
  saisiesButsEtPasses: "Saisies de buts et de passes",
  lignesDeFeuillesDeMatch: "Lignes de feuilles de match",
  evenementsDeFeuillesDeMatch: "Événements de feuilles de match",
  evenementsDuDirect: "Événements du direct",
  seances: "Séances (présences)",
  plansDeJeu: "Plans de jeu",
  compte: "Compte",
  sessions: "Sessions ouvertes",
  exercicesDeSignes: "Exercices écrits (nom retiré)",
  bilansEtObservationsDApresMatch: "Bilans et observations d'après-match qui le citent (nom retiré)",
  rapportsDeScouting: "Rapports de scouting qui le citent (nom retiré)",
  bilansDApresMatchDesignes: "Bilans d'après-match signés (signature retirée)",
  observationsDesignees: "Observations signées (signature retirée)",
  notesDeJoueursDesignees: "Notes de joueurs signées (signature retirée)",
  evenementsDuDirectDesignes: "Événements du direct signés (signature retirée)",
  comptesCreesDesignes: "Comptes créés par lui (référence retirée)",
  rapportsDeScoutingSignes: "Rapports de scouting signés (nom retiré)",
  marqueursDeSuppression: "Marqueurs de suppression ajoutés (empreintes, sans nom)",
};

/** Les lignes d'un bilan d'effacement, dans l'ordre de l'API, sans les zeros. */
export function lignesBilan(bilan: Record<string, number>): { cle: string; libelle: string; nombre: number }[] {
  return Object.entries(bilan)
    .filter(([, n]) => n > 0)
    .map(([cle, nombre]) => ({ cle, libelle: LIBELLE_BILAN[cle] ?? cle, nombre }));
}

/** Le nom d'un fichier d'export : sans nom de personne, avec le type et la date. */
export function nomFichierExport(type: TypePersonne, id: string, le: Date): string {
  return `export-${type === "joueurs" ? "joueur" : "compte"}-${id.slice(0, 8)}-${le.toISOString().slice(0, 10)}.json`;
}

export const nomPersonne = (p: { nom: string; prenom: string | null }): string => [p.prenom, p.nom].filter(Boolean).join(" ");
