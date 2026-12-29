"use client";
// src/features/classement/components/ResultatsBulle.tsx
//
// Un nombre du classement (V, N ou D) qui, au survol, ouvre une petite bulle : l'adversaire et le score de chaque match concerne,
// chaque ligne menant a la feuille du match. Souris : ouverture apres un court delai (on ne l'ouvre pas en balayant le tableau),
// fermeture a la sortie sauf si on entre dans la bulle. Clavier : ouverture au focus, Echap ferme. Tactile : un appui ouvre.
// Un 0 n'ouvre rien.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { Flottant } from "@/shared/ui/Flottant";
import { resultatsDuClub, type MatchResultat, type TypeResultat } from "@/features/classement/lib/resultats-club";

const DELAI_OUVERTURE_MS = 400;
const DELAI_FERMETURE_MS = 250;

const NOMS: Record<TypeResultat, [string, string]> = { v: ["victoire", "victoires"], n: ["nul", "nuls"], d: ["défaite", "défaites"] };
const COULEUR: Record<TypeResultat, string> = { v: "text-win", n: "text-draw", d: "text-loss" };
const PASTILLE: Record<TypeResultat, string> = { v: "text-win bg-win/12", n: "text-draw bg-draw/12", d: "text-loss bg-loss/12" };

interface Props {
  clubId: string;
  clubNom: string;
  type: TypeResultat;
  valeur: number;
  matchs: readonly MatchResultat[];
  nomClub: (id: string) => string;
}

export function ResultatsBulle({ clubId, clubNom, type, valeur, matchs, nomClub }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const [ancre, setAncre] = useState<HTMLButtonElement | null>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);

  const arreter = () => { if (minuterie.current) clearTimeout(minuterie.current); minuterie.current = null; };
  const planifier = (ouvrir: boolean) => {
    arreter();
    minuterie.current = setTimeout(() => setOuvert(ouvrir), ouvrir ? DELAI_OUVERTURE_MS : DELAI_FERMETURE_MS);
  };
  useEffect(() => arreter, []);

  // La liste n'est calculee qu'a l'ouverture : un tableau de 14 clubs ne calcule rien tant qu'on ne survole rien.
  const resultats = useMemo(() => (ouvert ? resultatsDuClub(clubId, matchs, type) : []), [ouvert, clubId, matchs, type]);

  const [singulier, pluriel] = NOMS[type];
  const libelle = `${valeur} ${valeur > 1 ? pluriel : singulier}`;

  if (valeur === 0) return <span className="text-faint">0</span>;

  return (
    <>
      <button
        ref={setAncre}
        type="button"
        data-testid={`resultats-${type}`}
        aria-label={`${libelle} de ${clubNom}, voir les matchs`}
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        className={`min-w-6 cursor-help rounded-md px-1 sm:min-w-[30px] sm:px-2 py-0.5 tabular-nums hover:bg-panel2 focus-visible:bg-panel2 ${COULEUR[type]}`}
        onMouseEnter={() => planifier(true)}
        onMouseLeave={() => planifier(false)}
        onFocus={() => { arreter(); setOuvert(true); }}
        onBlur={() => planifier(false)}
        onClick={() => { arreter(); setOuvert((o) => !o); }}
      >
        {valeur}
      </button>
      {ouvert && (
        <Flottant ancre={ancre} onFermer={() => { arreter(); setOuvert(false); }} largeur={210} hauteurMax={224} className="p-1" role="dialog" ariaLabel={`${libelle} de ${clubNom}`}>
          <div onMouseEnter={arreter} onMouseLeave={() => planifier(false)} onFocus={arreter} onBlur={() => planifier(false)} data-testid="resultats-bulle">
            <ul className="m-0 list-none p-0">
              {resultats.map((r) => (
                <li key={r.matchId}>
                  <Link
                    href={`/matchs/${r.matchId}`}
                    title="Feuille de match"
                    className="flex items-center justify-between gap-2.5 rounded-md px-2 py-1.5 text-[13px] text-ink hover:bg-panel2 focus-visible:bg-panel2"
                  >
                    <span className="truncate">{nomClub(r.adversaireId)}</span>
                    <span className={`shrink-0 rounded-md px-2 py-0.5 font-display text-[13px] font-bold tabular-nums ${PASTILLE[type]}`}>{r.pour} – {r.contre}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Flottant>
      )}
    </>
  );
}
