// src/features/presentation/lib/contact.ts
//
// Adresse affichee pour demander une demonstration. Lue dans CONTACT_COMMERCIAL ; absente ou mal ecrite, la page le dit au lieu
// d'inventer une adresse (l'adresse RGPD ne la remplace pas : ce n'est pas le meme usage).

export function contactCommercial(env: Record<string, string | undefined> = process.env): string | null {
  const v = env.CONTACT_COMMERCIAL?.trim();
  return v && /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(v) ? v : null;
}
