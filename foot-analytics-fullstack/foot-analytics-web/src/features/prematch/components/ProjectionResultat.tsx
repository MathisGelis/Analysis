// src/features/prematch/components/ProjectionResultat.tsx
//
// Projection du resultat d'un match (modele de Poisson, ou score appris par l'IA) : probabilites de victoire, nul et defaite,
// score le plus probable. Se tait (et dit pourquoi) quand l'echantillon est trop petit. Fonction du rapport pre-match.

import { decimal } from "@/features/analyse/lib/tendances-format";

import type { RapportPrematch } from "../lib/prematch-types";

/** La methode de la projection, en clair (la meme phrase que le PDF et le PowerPoint). */
export function libelleMethodeProjection(p: { source?: "poisson" | "ia"; modele?: string }): string {
  return p.source === "ia"
    ? `Score prédit par l'IA${p.modele ? ` (${p.modele})` : ""}, appris sur les résultats passés`
    : "Modèle de Poisson sur les moyennes de buts";
}

export function ProjectionResultat({ r }: { r: RapportPrematch }) {
  const p = r.projection;
  if (!p) {
    return (
      <p className="text-sm text-muted">
        Pas assez de matchs joués pour projeter un résultat : il en faut au moins 5 de chaque côté ({r.monEquipe.matchs} pour nous, {r.adversaire.matchs} pour {r.adversaire.clubNom}).
      </p>
    );
  }
  return (
    <>
      <div className="flex h-10 gap-0.5 overflow-hidden rounded-lg font-display text-lg font-semibold tabular-nums text-white" role="img"
        aria-label={`Victoire : ${p.pV} %, match nul : ${p.pN} %, défaite : ${p.pD} %`}>
        <Issue valeur={p.pV} fond="#1A7044" /><Issue valeur={p.pN} fond="#5B615D" /><Issue valeur={p.pD} fond="#A33236" />
      </div>
      <p className="mt-2 text-[13px] text-muted" aria-hidden>Victoire, nul, défaite</p>
      <div className="no-coupure mt-4 border-t border-line pt-4">
        <div className="text-sm text-muted">Score le plus probable</div>
        <div className="mt-1 font-display text-3xl font-bold tabular-nums text-ink">
          {p.scoreProbable.moi} – {p.scoreProbable.adv}
          <span className="ml-2 text-xs font-normal text-faint">{p.scoreProbable.proba} % de chances</span>
        </div>
        <p className="mt-1 text-[13px] text-muted">
          Buts attendus : {decimal(p.buts.moi)} pour nous, {decimal(p.buts.adv)} pour eux. {libelleMethodeProjection(p)}{" "}
          (sur au moins {p.matchs} matchs de chaque équipe){r.match ? `, ${r.match.domicile ? "à domicile" : "à l'extérieur"} compris` : ""}.
        </p>
      </div>
    </>
  );
}

/** Une issue dans la barre : sa largeur est sa probabilite ; le chiffre s'efface quand il ne tient plus. */
function Issue({ valeur, fond }: { valeur: number; fond: string }) {
  if (valeur <= 0) return null;
  return <span className="flex min-w-0 items-center overflow-hidden whitespace-nowrap px-3" style={{ width: `${valeur}%`, background: fond }}>{valeur >= 12 ? `${valeur} %` : ""}</span>;
}
