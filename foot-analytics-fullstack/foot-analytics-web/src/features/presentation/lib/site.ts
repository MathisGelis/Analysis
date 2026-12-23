// src/features/presentation/lib/site.ts
//
// L'adresse publique du site, pour l'adresse de reference donnee aux moteurs de recherche et l'apercu des liens partages.

/** SITE_URL (le nom de domaine), sinon l'adresse de production du projet Vercel, sinon le poste de developpement. */
export function adresseDuSite(env: Record<string, string | undefined> = process.env): URL {
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  for (const adresse of [env.SITE_URL?.trim(), vercel && `https://${vercel}`]) {
    if (adresse && /^https?:\/\//.test(adresse) && URL.canParse(adresse)) return new URL(adresse);
  }
  return new URL("http://localhost:3000");
}
