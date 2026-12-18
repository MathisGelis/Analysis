// src/shared/lib/sante-texte.ts
//
// Reperage, dans un texte libre, d'un vocabulaire medical evident (blessure, diagnostic, traitement). Sert seulement a AVERTIR
// celui qui ecrit (jamais a bloquer ni a enregistrer quoi que ce soit) : les donnees de sante ont leur place dans le suivi des
// blessures, limite a la disponibilite du joueur. Liste courte et volontairement prudente : mieux vaut un oubli qu'un faux positif.

const MOTS = [
  "blessure", "blesse", "blessee", "entorse", "fracture", "dechirure", "elongation", "contracture", "tendinite", "tendon",
  "ligament", "menisque", "luxation", "commotion", "operation", "opere", "operee", "chirurgie", "irm", "radio", "scanner",
  "echographie", "kine", "kinesitherapeute", "medecin", "medical", "medicale", "medicament", "traitement", "diagnostic",
  "maladie", "malade", "asthme", "diabete", "epilepsie", "allergie", "depression", "anxiete", "enceinte", "grossesse",
  "pubalgie", "lombalgie", "hernie", "infiltration", "antidouleur", "douleur", "douleurs", "plâtre", "platre", "bequilles",
];

const sansAccent = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const DICTIONNAIRE = new Set(MOTS.map(sansAccent));

/** Les mots medicaux trouves dans le texte (sans doublon, dans l'ordre d'apparition, tels qu'ecrits). */
export function motsDeSante(texte: string | null | undefined): string[] {
  if (!texte) return [];
  const trouves: string[] = [];
  const vus = new Set<string>();
  for (const mot of texte.split(/[^\p{L}]+/u)) {
    const cle = sansAccent(mot);
    if (cle && DICTIONNAIRE.has(cle) && !vus.has(cle)) {
      vus.add(cle);
      trouves.push(mot);
    }
  }
  return trouves;
}
