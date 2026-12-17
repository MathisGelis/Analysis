// src/features/direct/lib/direct-types.ts
//
// Ce que l'API du direct renvoie (voir foot-analytics-api/src/features/direct) et le vocabulaire des actions.

export type Cote = "dom" | "ext";

export type TypeAction =
  | "tir" | "arret" | "corner" | "coup_franc" | "penalty" | "faute" | "hors_jeu" | "carton_jaune" | "carton_rouge" | "remplacement" | "blessure" | "systeme";

export type StatutDirect = "avant" | "en_cours" | "pause" | "mi_temps" | "termine";
export type ActionChrono = "demarrer" | "pause" | "reprendre" | "mi_temps" | "deuxieme_periode" | "fin" | "corriger";

export interface EvenementDirect {
  id: string;
  cote: Cote;
  type: TypeAction;
  resultat: string | null;
  periode: number;
  minute: number;
  joueurNumero: number | null;
  joueurNom: string | null;
  joueurId: string | null;
  joueur2Numero: number | null;
  joueur2Nom: string | null;
  joueur2Id: string | null;
  zoneTier: number | null;
  zoneCouloir: number | null;
  zoneCadre: number | null;
  /** Position exacte d'un tir (0 = son but ... 1 = but adverse ; 0 = gauche ... 1 = droite) ; absente des tirs saisis par zone. */
  posX?: number | null;
  posY?: number | null;
  contextes: string[];
  /** Fabrique par le serveur ; absent tant que l'evenement n'a pas fait l'aller-retour. */
  minuteAffichee?: string;
  creeLe?: string;
}

/** L'evenement tel qu'on l'envoie : tout sauf ce que le serveur ajoute. */
export type SaisieEvenement = Omit<EvenementDirect, "minuteAffichee" | "creeLe">;

export interface JoueurDirect {
  id: string;
  nom: string;
  prenom: string | null;
  poste: string | null;
  numero: number | null;
  role: "titulaire" | "remplacant" | "groupe";
  /** Score de fatigue (0-100), pour les alertes ; absent pour un saisisseur invite. */
  fatigue?: number | null;
}

export interface ChronoDirect {
  statut: StatutDirect;
  periode: number;
  accumuleMs: number;
  demarreLe: number | null;
  dureePeriodeMin: number;
  minute: number;
  clotureLe: string | null;
  serveurMs: number;
}

export interface CompteursCote {
  tirs: number; tirsCadres: number; buts: number; corners: number; coupsFrancs: number; penaltys: number;
  fautes: number; horsJeux: number; arrets: number; jaunes: number; rouges: number;
}

export interface EtatDirect {
  match: {
    id: string; clubDom: string; clubExt: string; nomDom: string; nomExt: string; equipeDomId: string | null; equipeExtId: string | null; saisonId?: string | null;
    date: string | null; heure: string | null; journee: string | null; competition: string | null; numeroFmi: string | null; statut: string;
  };
  nousCote: Cote;
  /** L equipe dont on saisit le match : celle du match, sinon une equipe de mon club qui a un effectif. */
  equipeNousId: string | null;
  chrono: ChronoDirect;
  evenements: EvenementDirect[];
  score: { dom: number; ext: number };
  compteurs: { dom: CompteursCote; ext: CompteursCote };
  joueurs: JoueurDirect[];
  /** Present seulement quand le direct est lu par un saisisseur invite. */
  invitation?: { libelle: string; peutChrono: boolean; expireLe: string };
  /** L'avant-match de ce match est-il fait (onze enregistre pour ce match) ? Sinon le staff est renvoye vers l'avant-match. */
  avantMatch?: { pret: boolean; titulaires: number; banc: number; possible: boolean };
  /** Le onze du coup d'envoi (11 postes dans l'ordre du terrain, gardien d'abord, "" = poste vide) et son dispositif ; null tant que l'avant-match n'est pas fait. */
  compo?: { formation: string; titulaires: string[] } | null;
}

/* ---- Invitations a saisir ---- */
export interface InvitationVue {
  id: string; libelle: string; peutChrono: boolean; expireLe: string; ouvertLe: string | null; revoqueLe: string | null;
  derniereActiviteLe: string | null; creeLe: string; etat: "en_attente" | "ouverte" | "expiree" | "revoquee";
}
export interface InvitationCreee { invitation: InvitationVue; jeton: string }
