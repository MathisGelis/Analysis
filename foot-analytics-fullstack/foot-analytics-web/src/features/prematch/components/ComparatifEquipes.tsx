// src/features/prematch/components/ComparatifEquipes.tsx
//
// Les deux equipes face a face, critere par critere. La meilleure valeur de chaque ligne chiffree
// est mise en avant ; une equipe sans match joue s'affiche en tirets (aucun chiffre invente).

import type { ReactNode } from "react";

import { FormeStrip } from "@/shared/ui/Charts";
import { PastilleSens } from "@/features/analyse/components/PastilleSens";
import { decimal, libelleSerie, serieFavorable } from "@/features/analyse/lib/tendances-format";
import type { ProfilPrematch } from "@/features/prematch/lib/prematch-types";

type Cote = "moi" | "adv" | null;

/** Qui a la meilleure valeur : `plusHaut` si grand est bon, sinon petit est bon. */
function meilleur(a: number | null, b: number | null, plusHaut: boolean): Cote {
  if (a === null || b === null || a === b) return null;
  return (a > b) === plusHaut ? "moi" : "adv";
}

const rang = (r: number | null) => (r === null ? "—" : r === 1 ? "1er" : `${r}e`);

/** Deux barres en miroir, a la meme echelle : la notre part du milieu vers la gauche, la leur vers la droite. */
function Barre({ part, cote }: { part: number; cote: "moi" | "adv" }) {
  return (
    <span aria-hidden className={`flex h-3 min-w-0 flex-1 ${cote === "moi" ? "justify-end" : ""}`}>
      <span className={`block h-full rounded-[3px] ${cote === "moi" ? "bg-accent" : "bg-faint"}`} style={{ width: `${part * 100}%` }} />
    </span>
  );
}

function Ligne({ label, moi, adv, avantage, barres }: {
  label: string; moi: ReactNode; adv: ReactNode; avantage?: Cote; /** Les deux valeurs a dessiner en barres. */ barres?: [number, number] | null;
}) {
  const style = (c: "moi" | "adv") => (avantage === c ? "font-semibold text-accent" : "text-ink");
  const libelle = "text-[13px] font-normal text-muted";
  const max = barres ? Math.max(...barres) : 0;
  const avecBarre = (valeur: ReactNode, cote: "moi" | "adv") => (!barres || max <= 0 ? valeur : (
    <span className={`flex items-center gap-3 ${cote === "adv" ? "flex-row-reverse" : ""}`}>
      <span className="w-10 shrink-0 text-center font-display text-lg font-semibold leading-none">{valeur}</span>
      <Barre part={barres[cote === "moi" ? 0 : 1] / max} cote={cote} />
    </span>
  ));
  return (
    <>
      {/* Telephone : le critere passe au-dessus des deux valeurs, qui se partagent la largeur a egalite. */}
      <tr className="border-t border-line sm:hidden">
        <th colSpan={3} scope="colgroup" className={`px-2 pt-2.5 text-center ${libelle}`}>{label}</th>
      </tr>
      <tr className="sm:border-t sm:border-line">
        <td className={`py-2.5 pr-3 text-right tabular-nums max-sm:w-1/2 max-sm:pt-1 sm:w-[38%] ${style("moi")}`}>{avecBarre(moi, "moi")}</td>
        <th scope="row" className={`px-2 py-2.5 text-center max-sm:hidden sm:w-[24%] ${libelle}`}>{label}</th>
        <td className={`py-2.5 pl-3 text-left tabular-nums max-sm:w-1/2 max-sm:pt-1 sm:w-[38%] ${style("adv")}`}>{avecBarre(adv, "adv")}</td>
      </tr>
    </>
  );
}

export function ComparatifEquipes({
  moi, adv, domicileMoi,
}: { moi: ProfilPrematch; adv: ProfilPrematch; domicileMoi: boolean | null }) {
  const vide = (p: ProfilPrematch) => p.matchs === 0;
  const num = (p: ProfilPrematch, v: number, d = 2) => (vide(p) ? "—" : decimal(v, d));
  const serie = (p: ProfilPrematch) => p.serie ? (
    <span className={serieFavorable(p.serie.type) ? "text-win" : "text-loss"}>{libelleSerie(p.serie.type, p.serie.longueur)}</span>
  ) : <span className="text-faint">—</span>;
  const lieu = (p: ProfilPrematch, cle: "domicile" | "exterieur") =>
    p[cle].joues === 0 ? "—" : `${decimal(p[cle].ppm, 2)} pts/match (${p[cle].joues} m.)`;
  const paire = (a: number | null, b: number | null): [number, number] | null => (a === null || b === null || vide(moi) || vide(adv) ? null : [a, b]);
  const ordre = (p: ProfilPrematch) => (p.rang === null ? null : p.rang);

  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Comparaison de {moi.nom} et {adv.nom}</caption>
      <thead>
        <tr>
          <th scope="col" className="pb-3 pr-3 text-right font-display text-base font-bold text-ink max-sm:w-1/2 sm:w-[38%]">{moi.nom}</th>
          <td className="w-[24%] max-sm:hidden" />
          <th scope="col" className="pb-3 pl-3 text-left font-display text-base font-bold text-ink max-sm:w-1/2 sm:w-[38%]">{adv.nom}</th>
        </tr>
      </thead>
      <tbody>
        <Ligne label="Classement" moi={rang(moi.rang)} adv={rang(adv.rang)} avantage={meilleur(ordre(moi), ordre(adv), false)} />
        <Ligne label="Points" moi={moi.pts ?? "—"} adv={adv.pts ?? "—"} avantage={meilleur(moi.pts, adv.pts, true)} barres={paire(moi.pts, adv.pts)} />
        <Ligne label="Matchs joués" moi={moi.matchs} adv={adv.matchs} />
        <Ligne label="Points / match" moi={num(moi, moi.ppm)} adv={num(adv, adv.ppm)}
          avantage={vide(moi) || vide(adv) ? null : meilleur(moi.ppm, adv.ppm, true)} barres={paire(moi.ppm, adv.ppm)} />
        <Ligne label="Buts marqués / match" moi={num(moi, moi.bpm)} adv={num(adv, adv.bpm)}
          avantage={vide(moi) || vide(adv) ? null : meilleur(moi.bpm, adv.bpm, true)} barres={paire(moi.bpm, adv.bpm)} />
        <Ligne label="Buts encaissés / match" moi={num(moi, moi.bcm)} adv={num(adv, adv.bcm)}
          avantage={vide(moi) || vide(adv) ? null : meilleur(moi.bcm, adv.bcm, false)} barres={paire(moi.bcm, adv.bcm)} />
        <Ligne label="Dynamique"
          moi={moi.sens === "insuffisant" ? <span className="text-faint">Trop tôt</span> : <PastilleSens sens={moi.sens} libelle={moi.libelle} />}
          adv={adv.sens === "insuffisant" ? <span className="text-faint">Trop tôt</span> : <PastilleSens sens={adv.sens} libelle={adv.libelle} />} />
        <Ligne label="Forme (5 derniers)"
          moi={<span className="inline-flex justify-end"><FormeStrip values={moi.formeRecente} /></span>}
          adv={<FormeStrip values={adv.formeRecente} />} />
        <Ligne label="Série en cours" moi={serie(moi)} adv={serie(adv)} />
        <Ligne label={domicileMoi === true ? "À domicile (ce match)" : "À domicile"} moi={lieu(moi, "domicile")} adv={lieu(adv, "domicile")} />
        <Ligne label={domicileMoi === false ? "À l'extérieur (ce match)" : "À l'extérieur"} moi={lieu(moi, "exterieur")} adv={lieu(adv, "exterieur")} />
      </tbody>
    </table>
  );
}
