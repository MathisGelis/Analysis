// src/features/conservation/conservation.ts
//
// Durees de conservation des donnees personnelles (RGPD, principe de limitation) et regles pour savoir ce qui a expire.
// Fonctions pures. Les durees se reglent par variables d'environnement ; les valeurs par defaut sont celles retenues par
// l'exploitant (voir SECURITE-RGPD.md et la politique de confidentialite).

import { parseDateFlexible } from "@/common/dates";

const entier = (valeur: string | undefined, defaut: number, min: number): number => {
  const n = Number(valeur);
  return Number.isFinite(n) && n >= min ? Math.floor(n) : defaut;
};

export interface DureesConservation {
  /** Blessures : supprimees ce nombre d'annees apres la fin de la saison ou elles ont commence. */
  santeAnnees: number;
  /** Joueurs sans match depuis ce nombre de saisons : fiche anonymisee ; feuilles de match de ces saisons : noms retires. */
  joueurSaisons: number;
  /** Comptes desactives depuis ce nombre de mois : supprimes (jamais un administrateur). */
  compteDesactiveMois: number;
}

export function dureesConservation(env: Record<string, string | undefined> = process.env): DureesConservation {
  return {
    santeAnnees: entier(env.CONSERVATION_SANTE_ANNEES, 1, 1),
    joueurSaisons: entier(env.CONSERVATION_JOUEUR_SAISONS, 5, 1),
    compteDesactiveMois: entier(env.CONSERVATION_COMPTE_DESACTIVE_MOIS, 12, 1),
  };
}

/** Fin de la saison (30 juin) qui contient cette date : une saison va de juillet a juin. null si la date est illisible. */
export function finDeSaison(date: string | null | undefined): Date | null {
  const t = parseDateFlexible(date ?? null);
  if (t === null) return null;
  const d = new Date(t);
  const annee = d.getUTCMonth() >= 6 ? d.getUTCFullYear() + 1 : d.getUTCFullYear();
  return new Date(Date.UTC(annee, 5, 30, 23, 59, 59));
}

/** Une blessure a-t-elle depasse sa duree de conservation ? Sans date lisible, on part de sa date d'enregistrement. */
export function blessureExpiree(dateDebut: string | null | undefined, creeLe: Date | string, maintenant: Date, annees: number): boolean {
  const fin = finDeSaison(dateDebut) ?? finDeSaison(new Date(creeLe).toISOString());
  if (!fin) return false;
  const limite = new Date(fin.getTime());
  limite.setUTCFullYear(limite.getUTCFullYear() + annees);
  return maintenant.getTime() > limite.getTime();
}

/** Une saison (annee de debut) est-elle sortie de la periode de conservation des joueurs ? */
export const saisonExpiree = (anneeDebut: number, anneeCourante: number, saisons: number): boolean => anneeCourante - anneeDebut >= saisons;

/** Un compte desactive depuis plus de `mois` mois, et qui n'est pas administrateur, est a supprimer. */
export function compteASupprimer(u: { role: string; desactiveLe: string | null }, maintenant: Date, mois: number): boolean {
  if (u.role === "admin" || !u.desactiveLe) return false;
  const limite = new Date(maintenant.getTime());
  limite.setUTCMonth(limite.getUTCMonth() - mois);
  return u.desactiveLe < limite.toISOString();
}

export const NOM_ANONYME = "Anonyme";

/** La cle d'un joueur sur une feuille de match, quand il n'a pas de licence : son club, son nom et son prenom. */
const sansAccent = (s: string | null | undefined): string =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();

export const cleFeuille = (clubId: string | null | undefined, nom: string | null | undefined, prenom: string | null | undefined): string =>
  `${clubId ?? ""}|${sansAccent(nom)}|${sansAccent(prenom)}`;

/** Une blessure encore en cours (indisponible, ou retour estime a venir) n'est jamais supprimee, quelle que soit sa date. */
export function blessureEnCours(statut: string | null | undefined, retourEstime: string | null | undefined, maintenant: Date): boolean {
  if ((statut ?? "").toLowerCase().startsWith("indispo")) return true;
  const retour = parseDateFlexible(retourEstime ?? null);
  return retour !== null && retour > maintenant.getTime();
}

/**
 * Un match sorti de la periode de conservation des joueurs : par sa saison, ou, sans saison (feuille importee dont la saison n'a
 * pas pu etre deduite), par sa date ; sans date lisible non plus, il est garde.
 */
export function matchExpire(
  m: { saisonId?: string | null; date?: string | null },
  anneeDeSaison: ReadonlyMap<string, number>,
  anneeCourante: number,
  saisons: number,
): boolean {
  const annee = m.saisonId ? anneeDeSaison.get(m.saisonId) : undefined;
  if (annee !== undefined) return saisonExpiree(annee, anneeCourante, saisons);
  const fin = finDeSaison(m.date ?? null);
  if (!fin) return false;
  return saisonExpiree(fin.getUTCFullYear() - 1, anneeCourante, saisons);
}

/** Ce que devient une fiche de joueur anonymisee : tout ce qui identifie ou decrit la personne est efface, les compteurs repartent a zero. */
export function anonymisationJoueur(): Record<string, unknown> {
  return {
    nom: NOM_ANONYME,
    prenom: null,
    licence: null,
    dateNaissance: null,
    commentaire: null,
    tailleCm: null,
    poidsKg: null,
    piedFort: null,
    numeroFavori: null,
    poste: null,
    posteSaisi: false,
    postes: null,
    statutMutation: null,
    equipesAttachees: null,
    typeDiscipline: null,
    noteMoyenne: null,
    blessuresAnt: 0,
    scoreFatigue: null,
    fatigueEntree: null,
    fatigueDetail: null,
    acwr: null,
    chargeAcute7j: null,
    chargeChronic28j: null,
  };
}
