"use client";

// src/features/comparateur/components/Comparateur.tsx
//
// Le comparateur : le choix des joueurs (recherche, poste, club), le radar des rangs parmi les joueurs du meme poste, le tableau cote a
// cote (par 90 minutes ou totaux) et, pour mes joueurs, les stats saisies en direct. La selection vit dans l'URL (?j=a,b,c) : on peut
// partager ou rouvrir une comparaison.

import { Cartons } from "@/shared/ui/FaitsMatch";
import { LegendeScores } from "@/features/transparence/components/LegendeScores";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Plus, Search, X } from "lucide-react";

import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { useClubsParId } from "@/features/clubs/lib/clubs-context";
import type { StatsJoueurDirect } from "@/features/analyse-jeu/lib/data-hub-types";
import { LIBELLE_FAMILLE, par90 } from "@/features/analyse-jeu/lib/stats-joueur";

import {
  cartonsPonderes, cleJoueur, comparer, ecrireSelection, type FiltrePoste, type JoueurChamp, lecture, MAX_COMPARES, meilleurs, MESURES,
  type Mesure, mesuresDuRadar, MINUTES_FIABLES, MINUTES_REFERENCE, nomComplet, parNonFiable, proposer,
} from "../lib/comparateur";
import { COULEURS, RadarComparaison } from "./RadarComparaison";

const POSTES: { id: FiltrePoste; libelle: string }[] = [
  { id: "tous", libelle: "Tous" }, { id: "gardien", libelle: "Gardiens" }, { id: "defenseur", libelle: "Défenseurs" }, { id: "milieu", libelle: "Milieux" }, { id: "attaquant", libelle: "Attaquants" },
];

const nb = (v: number | null, d: number): string => (v === null ? "–" : v.toFixed(d).replace(".", ","));
const chip = (actif: boolean) => `min-h-8 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${actif ? "border-accent bg-accent/15 text-ink" : "border-line bg-surface text-muted hover:text-ink"}`;

interface Props {
  pool: JoueurChamp[];
  cles: string[];
  directs: Record<string, StatsJoueurDirect | null>;
  monClubId: string;
  libelleChampionnat: string;
}

export function Comparateur({ pool, cles, directs, monClubId, libelleChampionnat }: Props) {
  const router = useRouter();
  const chemin = usePathname();
  const clubs = useClubsParId();
  const [enCours, demarrer] = useTransition();
  const [poste, setPoste] = useState<FiltrePoste>("tous");
  const [recherche, setRecherche] = useState("");
  const [monClub, setMonClub] = useState(false);
  const [mode, setMode] = useState<"p90" | "tot">("p90");

  const parCle = useMemo(() => new Map(pool.map((p) => [cleJoueur(p), p])), [pool]);
  const choisis = cles.map((k) => parCle.get(k)).filter((p): p is JoueurChamp => !!p);
  const lignes = useMemo(() => comparer(choisis, pool), [choisis, pool]);
  const mesures = mesuresDuRadar(lignes);
  const propositions = useMemo(() => proposer(pool, { poste, recherche, clubId: monClub ? monClubId : null, exclus: new Set(cles) }), [pool, poste, recherche, monClub, monClubId, cles]);

  const aller = (suite: string[]) => demarrer(() => router.replace(suite.length ? `${chemin}?j=${encodeURIComponent(ecrireSelection(suite))}` : chemin, { scroll: false }));
  const ajouter = (j: JoueurChamp) => { if (cles.length < MAX_COMPARES) aller([...cles, cleJoueur(j)]); };
  const retirer = (k: string) => aller(cles.filter((c) => c !== k));
  const nomClub = (id: string) => clubs.get(id)?.nom ?? "Club";

  const valeur = (l: (typeof lignes)[number], m: Mesure): string => {
    const brut = l.mesures[m.cle];
    if (brut === null) return "–";
    if (mode === "p90" || m.cle === "minutesParMatch" || m.cle === "titulairePct") return nb(brut, m.decimales);
    const j = l.joueur;
    return String(m.cle === "butsPar90" ? j.buts : m.cle === "passesPar90" ? j.passesDecisives : cartonsPonderes(j));
  };
  const libelleMesure = (m: Mesure) => (mode === "tot" && m.unite === "/90" ? m.libelle : `${m.libelle} (${m.unite})`);
  const avecDirect = lignes.filter((l) => directs[l.cle]);
  const maLecture = lecture(lignes, mesures);
  const sansRang = lignes.every((l) => mesures.every((m) => l.rangs[m.cle] === null));

  return (
    <div className="space-y-5 fade-up" data-testid="comparateur" aria-busy={enCours}>
      <header className="space-y-1">
        <div className="text-[11px] font-semibold uppercase tracking-widest text-faint">{libelleChampionnat}</div>
        <h1 className="font-display text-2xl font-bold text-ink">Comparateur de joueurs</h1>
        <p className="max-w-3xl text-sm text-muted">Compare jusqu&apos;à {MAX_COMPARES} joueurs du championnat sur ce que l&apos;app sait déjà d&apos;eux, à 90 minutes, avec leur rang parmi les joueurs du même poste.</p>
      </header>

      <section aria-label="Joueurs comparés" className="panel space-y-3 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-bold text-ink">Joueurs comparés <span className="text-sm font-normal text-muted">({choisis.length} sur {MAX_COMPARES})</span></h2>
          {choisis.length > 0 && <button type="button" className="text-xs font-semibold text-accent" onClick={() => aller([])}>Tout retirer</button>}
        </div>
        {choisis.length === 0 ? (
          <p className="text-sm text-muted">Aucun joueur choisi. Ajoute-en depuis la liste ci-dessous.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {choisis.map((j, i) => {
              const k = cleJoueur(j);
              return (
                <li key={k} data-testid="joueur-compare" className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl border-2 bg-surface p-2.5" style={{ borderColor: COULEURS[i] }}>
                  <ClubBadge clubId={j.clubId} size={30} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink">{j.id ? <Link href={`/joueur/${j.id}`} className="hover:text-accent">{nomComplet(j)}</Link> : nomComplet(j)}</div>
                    <div className="truncate text-[11px] text-faint">{nomClub(j.clubId)} · {LIBELLE_FAMILLE[lignes[i]?.famille ?? "inconnue"]} · {j.minutes} min</div>
                  </div>
                  <button type="button" onClick={() => retirer(k)} aria-label={`Retirer ${nomComplet(j)}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"><X size={15} /></button>
                </li>
              );
            })}
          </ul>
        )}

        {choisis.length < MAX_COMPARES && (
          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-[200px] flex-1">
                <span className="sr-only">Rechercher un joueur</span>
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
                <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un joueur" className="inp w-full !pl-8" />
              </label>
              <div role="group" aria-label="Filtrer par poste" className="flex flex-wrap gap-1.5">
                {POSTES.map((p) => <button key={p.id} type="button" aria-pressed={poste === p.id} className={chip(poste === p.id)} onClick={() => setPoste(p.id)}>{p.libelle}</button>)}
              </div>
              <button type="button" aria-pressed={monClub} className={chip(monClub)} onClick={() => setMonClub((v) => !v)}>Mon club</button>
            </div>
            {propositions.length === 0 ? (
              <p className="text-sm text-muted" data-testid="aucune-proposition">Aucun joueur ne correspond. Seuls les joueurs qui ont joué au moins un match du championnat sont proposés.</p>
            ) : (
              <ul className="grid max-h-72 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2" data-testid="propositions">
                {propositions.map((j) => (
                  <li key={cleJoueur(j)} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl border border-line bg-surface px-2.5 py-1.5">
                    <ClubBadge clubId={j.clubId} size={24} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-ink">{nomComplet(j)}</div>
                      <div className="truncate text-[11px] text-faint">{nomClub(j.clubId)} · {j.poste || "poste inconnu"} · {j.matchs} m · {j.minutes} min</div>
                    </div>
                    <button type="button" onClick={() => ajouter(j)} aria-label={`Ajouter ${nomComplet(j)}`} className="btn !min-h-8 !px-2.5 text-xs"><Plus size={13} /> Ajouter</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {lignes.length >= 2 && (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <section aria-label="Profils" className="panel space-y-2 p-4">
              <h2 className="font-display text-base font-bold text-ink">Profils</h2>
              {sansRang ? (
                <p className="panel-inset p-3 text-sm text-muted" data-testid="radar-vide">Pas assez de joueurs du même poste avec {MINUTES_REFERENCE} minutes jouées pour les classer : le tableau reste valable.</p>
              ) : (
                <RadarComparaison lignes={lignes} mesures={mesures} />
              )}
              <LegendeScores ids={["comparateur"]} className="mb-1" />
              <p className="text-xs text-muted">Chaque axe est un rang sur 100 parmi les joueurs du même poste de la poule (100 = le meilleur, au moins {MINUTES_REFERENCE} minutes jouées). Pointillés : moins de {MINUTES_FIABLES} minutes, lecture à confirmer.</p>
            </section>

            <section aria-label="Côte à côte" className="panel space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-ink">Côte à côte</h2>
                <div role="group" aria-label="Mesure" className="flex gap-1.5">
                  {([["p90", "Par 90 min"], ["tot", "Totaux"]] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={mode === id} className={chip(mode === id)} onClick={() => setMode(id)}>{l}</button>)}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="table-fm" data-testid="tableau-comparaison">
                  <thead>
                    <tr>
                      <th />
                      {lignes.map((l, i) => <th key={l.cle} className="text-right"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: COULEURS[i] }} />{l.joueur.nom}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {MESURES.map((m) => {
                      const tete = meilleurs(lignes, m);
                      return (
                        <tr key={m.cle}>
                          <td>{libelleMesure(m)}</td>
                          {lignes.map((l) => <td key={l.cle} className={`text-right tabular-nums ${tete.has(l.cle) ? "bg-win/15 font-bold text-win" : ""}`}>{valeur(l, m)}{mode === "p90" && l.mesures[m.cle] !== null && m.unite === "/90" && parNonFiable(l.joueur) ? "*" : ""}</td>)}
                        </tr>
                      );
                    })}
                    <tr><td>Matchs · titularisations</td>{lignes.map((l) => <td key={l.cle} className="text-right tabular-nums text-muted">{l.joueur.matchs} · {l.joueur.titularisations}</td>)}</tr>
                    <tr><td>Minutes jouées</td>{lignes.map((l) => <td key={l.cle} className="text-right tabular-nums text-muted">{l.joueur.minutes}</td>)}</tr>
                    <tr><td>Buts · passes décisives</td>{lignes.map((l) => <td key={l.cle} className="text-right tabular-nums text-muted">{l.joueur.buts} · {l.joueur.passesDecisives}</td>)}</tr>
                    <tr><td>Cartons</td>{lignes.map((l) => <td key={l.cle} className="text-right tabular-nums text-muted"><Cartons jaunes={l.joueur.cartonsJaunes} rouges={l.joueur.cartonsRouges} /></td>)}</tr>
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-faint">En vert : le meilleur de la ligne. * : moins de 180 minutes, un « par 90 » qui ne dit presque rien.</p>
            </section>
          </div>

          <section aria-label="Lecture" className="panel-inset space-y-1 p-4 text-sm" data-testid="lecture-comparaison">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-faint">Lecture</div>
            <p className="text-ink">{maLecture}</p>
          </section>

          {avecDirect.length > 0 && (
            <section aria-label="Stats du direct" className="panel space-y-3 p-4" data-testid="comparaison-direct">
              <h2 className="font-display text-base font-bold text-ink">Stats du direct</h2>
              <p className="text-xs text-muted">Saisies par ton staff pendant les matchs : seulement pour les joueurs de ton club.</p>
              <div className="overflow-x-auto">
                <table className="table-fm">
                  <thead><tr><th /> {lignes.map((l, i) => <th key={l.cle} className="text-right"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: COULEURS[i] }} />{l.joueur.nom}</th>)}</tr></thead>
                  <tbody>
                    {([
                      ["Tirs /90", (s: StatsJoueurDirect) => par90(s.tirs, s.presence?.minutes), 2],
                      ["Tirs cadrés /90", (s: StatsJoueurDirect) => par90(s.cadres, s.presence?.minutes), 2],
                      ["Passes clés /90", (s: StatsJoueurDirect) => par90(s.passesCles, s.presence?.minutes), 2],
                      ["xG /90", (s: StatsJoueurDirect) => par90(s.xg, s.presence?.minutes), 2],
                      ["Buts − xG", (s: StatsJoueurDirect) => (s.xg > 0 ? +(s.buts - s.xg).toFixed(2) : null), 2],
                      ["Fautes /90", (s: StatsJoueurDirect) => par90(s.fautes, s.presence?.minutes), 2],
                    ] as const).map(([titre, f, d]) => (
                      <tr key={titre}><td>{titre}</td>{lignes.map((l) => { const s = directs[l.cle]; return <td key={l.cle} className="text-right tabular-nums">{s ? nb(f(s), d) : "–"}</td>; })}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
