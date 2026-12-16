// En-tetes de securite du front (fonctions pures) : Content-Security-Policy par nonce posee par le middleware a chaque
// page (seuls les scripts portant le nonce s'executent, aucune ressource externe, frame-ancestors 'none').

/** Nonce aleatoire d'une requete (base64). */
export function nouveauNonce(): string {
  return btoa(crypto.randomUUID());
}

/**
 * Politique CSP. En developpement, React Refresh a besoin d'eval et du websocket du serveur de dev. Les styles
 * acceptent 'unsafe-inline' (attributs style={{...}} des composants) : sans risque d'execution de code.
 */
export function politiqueCsp(nonce: string, dev = false): string {
  const directives: string[] = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    // Application installable : son manifeste et son service worker, servis par le site lui-meme.
    "manifest-src 'self'",
    "worker-src 'self'",
    // Apercu de l'export (PDF genere par l'API, affiche depuis un blob).
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  return directives.join("; ");
}
