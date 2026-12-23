// src/features/auth/lien-activation.ts
//
// Le lien d'activation d'un compte : a usage unique, valable quelques jours. La personne y choisit elle-meme son mot de passe, que son
// gestionnaire ne connait donc jamais. La base ne garde que l'empreinte du jeton ; un nouveau lien remplace le precedent.

import { createHash, randomBytes } from "node:crypto";

export const DUREE_LIEN_JOURS = 7;
/** 32 octets en base64url : ecarte sans lire la base une valeur manifestement fausse. */
const JETON_VALIDE = /^[A-Za-z0-9_-]{43}$/;

const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export function nouveauLien(maintenant = Date.now()) {
  const jeton = randomBytes(32).toString("base64url");
  return {
    jeton,
    activationEmpreinte: empreinte(jeton),
    activationExpireLe: new Date(maintenant + DUREE_LIEN_JOURS * 86_400_000).toISOString(),
  };
}

/** L'empreinte a chercher en base, ou null si le jeton n'a pas la bonne forme. */
export const empreinteDuLien = (jeton: unknown): string | null =>
  typeof jeton === "string" && JETON_VALIDE.test(jeton) ? empreinte(jeton) : null;

/** A poser des que le compte change de main ou de mot de passe : le lien en circulation ne vaut plus rien. */
export const SANS_LIEN = { activationEmpreinte: null, activationExpireLe: null };
