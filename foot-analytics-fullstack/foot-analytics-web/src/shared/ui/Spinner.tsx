// Cercle de chargement decoratif (aria-hidden) : l'annonce aux lecteurs d'ecran est faite par l'ecran de chargement.
// Animation coupee si l'utilisateur prefere moins de mouvement ; l'anneau reste visible, fixe.

export function Spinner({ taille = 18, epaisseur = 2, className = "" }: { taille?: number; epaisseur?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid="spinner"
      className={`inline-block shrink-0 animate-spin rounded-full border-line2 border-t-accent ${className}`}
      style={{ width: taille, height: taille, borderWidth: epaisseur }}
    />
  );
}
