// src/features/legal/lib/identite.ts
//
// L'identite de l'editeur affichee dans les mentions legales et la politique de confidentialite : lue dans les variables
// d'environnement du front (renseignees sur Vercel, lues a la construction des pages). Une valeur absente reste « a completer »
// a l'ecran : rien n'est invente.

export interface IdentiteEditeur {
  /** Nom de l'editeur : nom et prenom (micro-entreprise), raison sociale (societe) ou nom de l'association. */
  nom: string | null;
  /** Forme juridique : « Micro-entreprise », « SAS au capital de ... », « Association loi 1901 »... */
  forme: string | null;
  adresse: string | null;
  /** SIRET, RCS ou numero RNA. */
  immatriculation: string | null;
  directeurPublication: string | null;
  /** Adresse e-mail pour les questions et les droits sur les donnees personnelles. */
  contactRgpd: string | null;
}

const lire = (env: Record<string, string | undefined>, cle: string): string | null => {
  const v = env[cle]?.trim();
  return v ? v : null;
};

export function identiteEditeur(env: Record<string, string | undefined> = process.env): IdentiteEditeur {
  return {
    nom: lire(env, "LEGAL_EDITEUR_NOM"),
    forme: lire(env, "LEGAL_EDITEUR_FORME"),
    adresse: lire(env, "LEGAL_EDITEUR_ADRESSE"),
    immatriculation: lire(env, "LEGAL_EDITEUR_IMMATRICULATION"),
    directeurPublication: lire(env, "LEGAL_DIRECTEUR_PUBLICATION"),
    contactRgpd: lire(env, "LEGAL_CONTACT_RGPD"),
  };
}

/** Les informations obligatoires encore absentes (pour un avertissement ou un test). */
export function manquantes(i: IdentiteEditeur): (keyof IdentiteEditeur)[] {
  return (Object.keys(i) as (keyof IdentiteEditeur)[]).filter((k) => i[k] === null);
}
