// src/features/acces/filtre-compte.ts
//
// Le filtre de visibilite d'une reponse pour un compte : champs prives des autres clubs masques, joueurs de moins de 15 ans des
// autres clubs reduits a « prenom + initiale ». Le meme pour les reponses JSON (VisibiliteInterceptor) et pour les fichiers
// generes (exports PowerPoint et PDF, qui ne passent pas par l'intercepteur).

import type { ContexteAcces } from "./contexte-acces";
import { estJoueurProtege, nomLibreProtege } from "./mineurs";
import type { MineursService } from "./mineurs.service";
import { filtrerReponse } from "./visibilite";

export async function filtrerPourCompte<T>(acces: ContexteAcces, corps: T, mineurs: MineursService): Promise<T> {
  if (acces.admin) return corps;
  const inst = await mineurs.instantane();
  const maintenant = new Date();
  const gere = (clubId: string | null | undefined) => acces.gereClub(clubId);
  return filtrerReponse(corps, gere, {}, 0, {
    objet: (o, clubId) => estJoueurProtege(o, inst, maintenant, clubId),
    texte: (t) => nomLibreProtege(t, inst, (c) => acces.gereClub(c)),
  });
}
