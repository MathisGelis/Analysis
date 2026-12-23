// src/features/audit/alertes.ts
//
// Regles d'alerte du journal d'audit (pures) : un comportement anormal laisse une trace "alerte.*" dans le journal,
// signalee aux administrateurs (page Journal, et webhook ALERTE_WEBHOOK_URL s'il est defini).
//   - consultations massives de fiches de joueurs d'autres clubs par un meme compte (extraction) ;
//   - recherches avancees de joueurs en serie par un meme compte (chacune rend jusqu'a 100 joueurs de tous les clubs) ;
//   - exports PowerPoint en serie par un meme compte ;
//   - un referent invite vient de choisir son club : l'administrateur verifie que c'est le bon ;
//   - echecs de connexion en rafale, tous comptes confondus (force brute, attaque par dictionnaire).

export interface RegleAlerte {
  alerte: string;
  /** Actions comptees. */
  surveille: string[];
  /** Compter par compte (sinon : globalement). */
  parCompte: boolean;
  fenetreMin: number;
  seuil: number;
  libelle: string;
}

export const REGLES_ALERTE: RegleAlerte[] = [
  {
    alerte: "alerte.consultations_massives",
    surveille: ["joueur.consultation_autre_club"],
    parCompte: true,
    fenetreMin: 10,
    seuil: 60,
    libelle: "Consultations massives de fiches de joueurs d'autres clubs",
  },
  {
    alerte: "alerte.recherches_massives",
    surveille: ["joueur.recherche_avancee"],
    parCompte: true,
    fenetreMin: 10,
    seuil: 40,
    libelle: "Recherches avancees de joueurs en serie",
  },
  {
    alerte: "alerte.export_massif",
    surveille: ["export.pptx"],
    parCompte: true,
    fenetreMin: 60,
    seuil: 20,
    libelle: "Exports en serie",
  },
  {
    alerte: "alerte.exports_droits_massifs",
    surveille: ["droits.export_joueur", "droits.export_compte"],
    parCompte: true,
    fenetreMin: 60,
    seuil: 10,
    libelle: "Exports de donnees de personnes en serie (droits des personnes)",
  },
  {
    alerte: "alerte.club_choisi",
    surveille: ["compte.club_choisi", "compte.club_a_valider"],
    parCompte: true,
    fenetreMin: 1,
    seuil: 1,
    libelle: "Un referent invite a choisi son club, ou attend sa validation : verifier que c'est le bon",
  },
  {
    alerte: "alerte.echecs_connexion",
    surveille: ["connexion.echec"],
    parCompte: false,
    fenetreMin: 15,
    seuil: 50,
    libelle: "Echecs de connexion repetes",
  },
];

/** Les regles concernees par une action. */
export function reglesPour(action: string, regles: RegleAlerte[] = REGLES_ALERTE): RegleAlerte[] {
  return regles.filter((r) => r.surveille.includes(action));
}

/** Debut de la fenetre d'une regle, en ISO. */
export function debutFenetre(regle: Pick<RegleAlerte, "fenetreMin">, maintenant: Date): string {
  return new Date(maintenant.getTime() - regle.fenetreMin * 60_000).toISOString();
}
