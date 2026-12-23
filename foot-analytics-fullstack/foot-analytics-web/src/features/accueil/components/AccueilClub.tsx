"use client";
// src/features/accueil/components/AccueilClub.tsx
//
// L'accueil d'un nouveau club en cinq etapes : ses feuilles, son club, ses equipes, son staff, c'est pret. Tout est enregistre au fur et a
// mesure : on peut fermer la page et reprendre.

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Circle } from "lucide-react";

import { Logo } from "@/features/shell/components/Logo";
import { useImports } from "@/features/fmi/lib/import-context";
import { CLE_ETAPE, DERNIERE, ETAPES, etapeDeReprise, etapeMax, lireEtape, type EtatAccueil } from "@/features/accueil/lib/accueil";
import { api, messageApi } from "@/shared/lib/api";

import { EtapeClub } from "./EtapeClub";
import { EtapeEquipes } from "./EtapeEquipes";
import { EtapeFeuilles } from "./EtapeFeuilles";
import { EtapePret } from "./EtapePret";
import { EtapeStaff } from "./EtapeStaff";

/** Ce que chaque etape recoit : l'etat lu sur le serveur, et comment le remplacer ou avancer. */
export interface PropsEtape {
  etat: EtatAccueil;
  setEtat: (e: EtatAccueil) => void;
  suivante: () => void;
  precedente: () => void;
}

export function AccueilClub() {
  const { busy } = useImports();
  const [etat, setEtat] = useState<EtatAccueil | null>(null);
  const [etape, setEtape] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const titre = useRef<HTMLDivElement>(null);

  const lire = useCallback(() => {
    setErreur(null);
    api.accueil().then((e) => {
      setEtat(e);
      let gardee: number | null = null;
      try { gardee = lireEtape(localStorage.getItem(CLE_ETAPE)); } catch { /* stockage indisponible */ }
      setEtape((x) => x ?? etapeDeReprise(e, gardee));
    }).catch((e) => setErreur(messageApi(e, "L'accueil n'a pas pu être lu.")));
  }, []);
  // Relu a la fin de chaque lot d'imports : les clubs et les equipes viennent des feuilles.
  useEffect(() => { if (!busy) lire(); }, [busy, lire]);

  const aller = (n: number) => {
    setEtape(n);
    try { localStorage.setItem(CLE_ETAPE, String(n)); } catch { /* stockage indisponible */ }
    window.scrollTo(0, 0);
    titre.current?.focus();
  };

  const max = etat ? etapeMax(etat) : 0;
  const props = etat && etape !== null
    ? { etat, setEtat, suivante: () => aller(Math.min(DERNIERE, etape + 1)), precedente: () => aller(etape - 1) }
    : null;

  return (
    <div className="mx-auto grid min-h-screen max-w-[1100px] grid-cols-[minmax(0,1fr)] content-start gap-x-14 px-4 py-6 text-base leading-6 sm:px-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:py-14">
      <aside className="min-w-0 max-lg:mb-7">
        <div className="mb-5 flex items-center gap-2.5 font-display text-xl font-bold text-ink lg:mb-8"><Logo size={28} /> Foot Analytics</div>
        <nav aria-label="Étapes de l'accueil">
          <ol className="relative flex gap-1 overflow-x-auto lg:flex-col">
            {ETAPES.map((t, i) => {
              const courante = i === etape;
              const faite = etape !== null && i < etape;
              return (
                <li key={t} className="shrink-0">
                  <button type="button" onClick={() => aller(i)} disabled={i > max || busy} aria-current={courante ? "step" : undefined}
                    className={`flex min-h-11 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-left ${courante ? "bg-accent/10 font-medium text-ink" : "text-muted enabled:hover:bg-panel2 enabled:hover:text-ink"}`}>
                    {faite ? <Check size={20} className="shrink-0 text-accent" aria-hidden /> : <Circle size={20} className={`shrink-0 ${courante ? "text-accent" : "text-faint"}`} aria-hidden />}
                    {t}{faite && <span className="sr-only"> (fait)</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <p className="mt-4 px-2.5 text-sm text-muted max-lg:hidden">Vous pouvez fermer la page et reprendre plus tard</p>
      </aside>

      <div ref={titre} tabIndex={-1} className="min-w-0 outline-none">
        {erreur && (
          <div role="alert" className="panel mb-5 flex flex-wrap items-center gap-3 p-4 text-danger">
            <span className="mr-auto">{erreur}</span><button type="button" className="btn min-h-11" onClick={lire}>Réessayer</button>
          </div>
        )}
        {!props ? !erreur && <p role="status" className="text-muted">Chargement…</p> : (
          <>
            {etape === 0 && <EtapeFeuilles {...props} />}
            {etape === 1 && <EtapeClub {...props} />}
            {etape === 2 && <EtapeEquipes {...props} />}
            {etape === 3 && <EtapeStaff {...props} />}
            {etape === 4 && <EtapePret {...props} />}
          </>
        )}
      </div>
    </div>
  );
}

/** Titre et chapo d'une etape. */
export function EnTete({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="font-display text-[32px] font-semibold leading-tight text-ink sm:text-[40px]">{titre}</h1>
      <p className="mt-2 max-w-[60ch] text-pretty text-lg leading-7 text-muted">{children}</p>
    </header>
  );
}

/** Le bas de chaque etape : revenir, avancer, et l'erreur du dernier enregistrement. */
export function Pied({ retour, suite, libelle = "Continuer", bloque = false, erreur }: {
  retour?: () => void; suite: () => void; libelle?: string; bloque?: boolean; erreur?: string | null;
}) {
  return (
    <div className="mt-8 border-t border-line pt-5">
      {erreur && <p role="alert" className="mb-3 text-danger">{erreur}</p>}
      <div className="flex justify-between gap-3">
        {retour ? <button type="button" className="btn min-h-11 px-5" onClick={retour}>Retour</button> : <span />}
        <button type="button" className="btn btn-primary min-h-11 px-5" onClick={suite} disabled={bloque}>{libelle}</button>
      </div>
    </div>
  );
}
