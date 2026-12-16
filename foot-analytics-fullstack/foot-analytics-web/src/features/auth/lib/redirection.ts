// Cibles de redirection ("?from=/matchs") : chemin INTERNE uniquement. Sinon /login?from=https://site-externe renverrait
// l'utilisateur connecte vers un site externe (open redirect, classique de l'hameconnage).

/** Renvoie `valeur` si c'est un chemin interne sur, sinon `defaut`. */
export function cheminInterne(valeur: string | null | undefined, defaut = "/"): string {
  if (!valeur) return defaut;
  // Doit commencer par un seul "/" : "//host" et "/\host" sont interpretes
  // comme des URL absolues par les navigateurs.
  if (!valeur.startsWith("/") || valeur.startsWith("//") || valeur.startsWith("/\\")) return defaut;
  // Pas de caracteres de controle (retour a la ligne : injection d'en-tete).
  if (/[\u0000-\u001f\u007f]/.test(valeur)) return defaut;
  return valeur;
}
