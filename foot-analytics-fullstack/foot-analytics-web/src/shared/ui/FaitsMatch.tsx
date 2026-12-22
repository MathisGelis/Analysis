// src/shared/ui/FaitsMatch.tsx
//
// Les faits de match, dessines comme l'arbitre les montre : un carton est un petit rectangle jaune ou rouge, un but un ballon.
// Les couleurs des cartons (.carton-*) ne suivent pas le theme : un carton jaune est jaune, de jour comme de nuit.

export type CouleurCarton = "jaune" | "rouge" | "vert";

/** Un carton. `libelle` = texte lu par un lecteur d'ecran ; a omettre quand le mot est deja ecrit a cote. */
export function Carton({ couleur, libelle, banc = false, className = "" }: {
  couleur: CouleurCarton; libelle?: string; /** Carton d'un entraineur ou dirigeant : contour seul. */ banc?: boolean; className?: string;
}) {
  return (
    <span className={`carton carton-${couleur} ${banc ? "carton-banc" : ""} ${className}`} title={libelle}
      {...(libelle ? { role: "img", "aria-label": libelle } : { "aria-hidden": true })} />
  );
}

/** Au-dela, un carton suivi du nombre : une rangee de rectangles ne se compte plus d'un coup d'oeil. */
const MAX_DESSINES = 4;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Les cartons d'un joueur : un rectangle par carton, les jaunes puis les rouges ; un tiret s'il n'en a pas. */
export function Cartons({ jaunes, rouges, tiret = true }: { jaunes?: number | null; rouges?: number | null; tiret?: boolean }) {
  const j = jaunes ?? 0, r = rouges ?? 0;
  if (j + r === 0) return tiret ? <span className="text-faint"><span aria-hidden>–</span><span className="sr-only">Aucun carton</span></span> : null;
  const libelle = [j > 0 ? pluriel(j, "jaune") : null, r > 0 ? pluriel(r, "rouge") : null].filter(Boolean).join(", ");
  const serie = (n: number, couleur: CouleurCarton) => n > MAX_DESSINES
    ? <span className="inline-flex items-center gap-1"><Carton couleur={couleur} /><span className="tabular-nums">{n}</span></span>
    : Array.from({ length: n }, (_, i) => <Carton key={`${couleur}-${i}`} couleur={couleur} />);
  return (
    <span className="inline-flex items-center gap-[3px] whitespace-nowrap align-middle" role="img" aria-label={`Cartons : ${libelle}`} title={libelle}>
      {serie(j, "jaune")}{serie(r, "rouge")}
    </span>
  );
}

/** Un total de cartons d'une couleur : le rectangle et le nombre. Rien pour zero, sauf si `zero`. */
export function NbCartons({ couleur, n, zero = false }: { couleur: CouleurCarton; n?: number | null; zero?: boolean }) {
  if (!n && !zero) return null;
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums"><Carton couleur={couleur} />{n ?? 0}<span className="sr-only"> {couleur}{(n ?? 0) > 1 ? "s" : ""}</span></span>;
}

export function Ballon({ taille = 18, className = "" }: { taille?: number; className?: string }) {
  return (
    <svg width={taille} height={taille} viewBox="-10 -10 20 20" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle r="8.5" fill="#fafaf5" stroke="#1b1f1c" strokeWidth="1.5" />
      <path d="M0-4 4-1 2.4 4h-4.8L-4-1zM0-4v-4M4-1l4-2M2.4 4l3 3M-2.4 4l-3 3M-4-1l-4-2" fill="#1b1f1c" stroke="#1b1f1c" strokeWidth="1.2" />
    </svg>
  );
}

/** Un remplacement : un joueur entre, un autre sort. */
export function Changement({ taille = 18, className = "" }: { taille?: number; className?: string }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4" />
    </svg>
  );
}
