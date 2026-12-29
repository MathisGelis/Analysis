// src/features/acces/visibilite.ts
//
// Matrice de visibilite entre clubs : ce qu'un compte voit d'un joueur selon qu'il est de SON club ou d'un autre.
// C'est l'UNIQUE definition de la regle ; elle est appliquee :
//   - par les controleurs (ContexteAcces.masquerPrive, filtrage des blessures, des seances...) ;
//   - en filet de securite par VisibiliteInterceptor, sur toutes les reponses de l'API : tout objet porteur d'un
//     clubId qui n'est pas le club du compte perd les champs prives, quelle que soit la route qui l'a produit.
//
//   Donnee                                         | Mon club              | Autre club
//   -----------------------------------------------+-----------------------+-----------
//   Nom, prenom, poste                             | oui                   | oui
//   Stats de match (faits), cartons, suspensions   | oui                   | oui
//   Evaluations calculees par l'app (note, profil) | oui (comptes du club) | jamais
//   Scouting, tactique, historique de clubs        | oui                   | oui
//   Numero de licence                              | oui                   | non
//   Date de naissance, taille, poids, pied fort    | oui                   | jamais
//   Sante, fatigue, charge, presences, commentaire | oui (comptes du club) | jamais
//   Blessure notee sur une feuille ou en direct    | oui (equipes gerees)  | en direct, celles que le compte a notees
//
// Les blessures (table blessures) et les seances (presences) sont rangees par club (blessures : puis par equipe geree) et ne sortent jamais d'un autre
// club : voir BlessuresController, EntrainementsController ; feuilles et direct : AccesService.cotesMedicaux. Fonctions pures, sans dependance.

import { initiale } from "./mineurs";

export type NiveauVisibilite = "partage" | "club";

export interface LigneMatrice {
  donnee: string;
  champs: readonly string[];
  /** "partage" : visible des autres clubs ; "club" : reserve au club du joueur. */
  autreClub: NiveauVisibilite;
}

export const MATRICE_VISIBILITE: readonly LigneMatrice[] = [
  { donnee: "Identite sportive", champs: ["nom", "prenom", "poste", "posteSaisi", "postes", "numeroFavori"], autreClub: "partage" },
  {
    donnee: "Stats de match",
    champs: ["matchs", "titularisations", "minutes", "buts", "passesDecisives"],
    autreClub: "partage",
  },
  { donnee: "Cartons et suspensions", champs: ["cartonsJaunes", "cartonsRouges"], autreClub: "partage" },
  {
    // Des evaluations construites par l'application a partir de plusieurs sources : un autre club n'en voit jamais, pour aucun
    // joueur. Il garde les faits (stats de match, cartons) ; l'evaluation reste l'affaire du club du joueur.
    donnee: "Evaluations calculees par l'app",
    champs: ["noteMoyenne", "typeDiscipline", "scoreDiscipline"],
    autreClub: "club",
  },
  { donnee: "Numero de licence", champs: ["licence"], autreClub: "club" },
  { donnee: "Date de naissance et morphologie", champs: ["dateNaissance", "tailleCm", "poidsKg", "piedFort"], autreClub: "club" },
  {
    donnee: "Sante, fatigue, charge, commentaires",
    champs: [
      "commentaire",
      "scoreFatigue",
      "fatigueEntree",
      "fatigueDetail",
      "acwr",
      "chargeAcute7j",
      "chargeChronic28j",
      "blessuresAnt",
      "finDerniereBlessure",
      "fatigueMoy",
    ],
    autreClub: "club",
  },
];

/** Champs reserves au club du joueur : jamais montres a un autre club. */
export const CHAMPS_PRIVES_JOUEUR: readonly string[] = MATRICE_VISIBILITE.filter((l) => l.autreClub === "club").flatMap((l) => l.champs);

/**
 * Champs de sante derives des blessures : en plus de la regle de club, ils suivent la portee des equipes gerees
 * (comme les blessures elles-memes). Un joueur d'une equipe hors perimetre reste visible, ces champs a null.
 */
export const CHAMPS_SANTE_DERIVEE_JOUEUR: readonly string[] = [
  "scoreFatigue",
  "fatigueDetail",
  "fatigueEntree",
  "blessuresAnt",
  "finDerniereBlessure",
];

const PRIVES = new Set(CHAMPS_PRIVES_JOUEUR);

/** Retire les champs prives d'un objet (copie). */
export function sansChampsPrives<T extends object>(objet: T): T {
  const copie: Record<string, unknown> = { ...(objet as Record<string, unknown>) };
  for (const champ of CHAMPS_PRIVES_JOUEUR) if (champ in copie && copie[champ] != null) copie[champ] = null;
  return copie as T;
}

/** Passe a null les champs de sante derives des blessures (copie, uniquement les cles presentes). */
export function sansSanteDerivee<T extends object>(objet: T): T {
  const copie: Record<string, unknown> = { ...(objet as Record<string, unknown>) };
  for (const champ of CHAMPS_SANTE_DERIVEE_JOUEUR) if (champ in copie) copie[champ] = null;
  return copie as T;
}

const estObjetSimple = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  !(v instanceof Date) &&
  !Buffer.isBuffer(v) &&
  Object.getPrototypeOf(v) !== null &&
  typeof (v as { pipe?: unknown }).pipe !== "function";

/** Club "proprietaire" d'un objet : le sien (clubId), celui de son cote d'un match (cote dom/ext), sinon celui du parent. */
type Club = string | null | undefined;
interface Contexte {
  club?: Club;
  match?: { dom: Club; ext: Club };
}

function clubDe(o: Record<string, unknown>, parent: Contexte): { connu: boolean; club: Club } {
  if ("clubId" in o) return { connu: true, club: o.clubId as Club };
  if (parent.match && (o.cote === "dom" || o.cote === "ext")) return { connu: true, club: parent.match[o.cote] };
  if ("club" in parent) return { connu: true, club: parent.club };
  return { connu: false, club: undefined };
}

/**
 * Parcourt une reponse et masque les champs prives de tout objet appartenant a un club que `gereClub` refuse. Un
 * objet appartient au club de son `clubId` ; sans clubId, a celui de son cote d'un match (lignes de feuille "dom" /
 * "ext" sous un match), sinon a celui de l'objet qui le contient (le onze d'un adversaire, ses entraineurs...).
 * Un objet dont le club est inconnu (ni clubId, ni parent porteur d'un club) n'est pas modifie.
 */
/** La protection des joueurs de moins de 15 ans des autres clubs (voir mineurs.ts), appliquee par le meme parcours. */
export interface ProtectionMineurs {
  /** Un objet d'un autre club, de ce club, est-il un joueur protege ? */
  objet: (objet: Record<string, unknown>, clubId: string | null | undefined) => boolean;
  /** Un texte libre qui est le nom complet d'un joueur protege : son pseudonyme ; sinon null. */
  texte: (texte: string) => string | null;
}

export function filtrerReponse<T>(
  valeur: T,
  gereClub: (clubId: string | null | undefined) => boolean,
  parent: Contexte = {},
  profondeur = 0,
  protection?: ProtectionMineurs,
): T {
  if (profondeur > 12 || valeur === null || valeur === undefined) return valeur;
  if (typeof valeur === "string") return (protection?.texte(valeur) ?? valeur) as T;
  if (Array.isArray(valeur)) return valeur.map((v) => filtrerReponse(v, gereClub, parent, profondeur + 1, protection)) as T;
  if (!estObjetSimple(valeur)) return valeur;
  const { connu, club } = clubDe(valeur, parent);
  const prive = connu && !gereClub(club);
  // Un joueur de moins de 15 ans d'un autre club : son nom se reduit a son initiale (voir mineurs.ts). Decide avant de masquer
  // ses champs prives, puisque sa date de naissance et sa licence servent a le reconnaitre.
  const mineur = prive && !!protection && protection.objet(valeur, club);
  const enfants: Contexte = connu ? { club } : { ...parent };
  if ("clubDom" in valeur && "clubExt" in valeur) {
    enfants.match = { dom: valeur.clubDom as Club, ext: valeur.clubExt as Club };
    if (!connu) delete enfants.club;
  }
  const sortie: Record<string, unknown> = {};
  for (const [cle, v] of Object.entries(valeur)) {
    sortie[cle] = prive && PRIVES.has(cle) ? null : filtrerReponse(v, gereClub, enfants, profondeur + 1, protection);
  }
  if (mineur) {
    sortie.nom = initiale(String(valeur.nom));
    sortie.moins15 = true;
  }
  return sortie as T;
}
