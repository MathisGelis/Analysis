// src/features/fmi/lib/photo-papier.ts
//
// Passage de la photo deposee sur la page d'import vers la page de saisie : en MEMOIRE seulement (jamais de stockage du navigateur,
// jamais d'adresse). Un rechargement de la page la perd, ce qui est voulu : elle contient des donnees de mineurs.

let photo: File | null = null;

export function confierPhoto(f: File | null): void {
  photo = f;
}

/** Reprend la photo confiee, une seule fois. */
export function reprendrePhoto(): File | null {
  const f = photo;
  photo = null;
  return f;
}
