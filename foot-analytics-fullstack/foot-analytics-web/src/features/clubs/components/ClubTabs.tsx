// src/features/clubs/components/ClubTabs.tsx
"use client";

// Vue tabulaire d'un club : Vue d'ensemble, Effectif, Matchs, Rapport.
// Toutes les donnees sont recues en props (chargees cote serveur).
// Les noms de joueurs sont resolus en liens vers leur fiche si le joueur
// existe en base ; sinon affichage en clair.

import { Abr, LegendeColonnes } from "@/shared/ui/LegendeColonnes";
import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, Check, Database, FileText,
  Star, Users, X,
} from "lucide-react";

import { TabBar } from "@/shared/ui/TabBar";
import { DataHubPanel } from "@/features/analyse-jeu/components/DataHubPanel";
import type { Club, Equipe, Joueur, RapportScouting, LigneClassement, Issue } from "@/shared/lib/types";
import { BarsChart, FormeStrip } from "@/shared/ui/Charts";
import { FatigueBar } from "@/features/joueurs/components/FatigueBar";
import { plusFatigues } from "@/features/joueurs/lib/fatigue";
import { classeBadgeMutation } from "@/features/tactique/lib/mutations";
import { Pitch, type JoueurTerrain } from "@/shared/ui/Pitch";
import { dispositifAffiche, formationDuOnze, nomDeFamille, ordonnerPourTerrain, type DispositifAffiche } from "@/features/analyse/lib/dispositif-equipe";
import type { SituationClub } from "@/features/analyse/lib/situation-types";

import { encreSur, identiteClub } from "@/features/clubs/lib/club-identite";
import { ClubBadge } from "./ClubBadge";
import { libelleFormation } from "@/shared/lib/formation";

type Tab = "overview" | "effectif" | "matchs" | "scouting" | "datahub";

interface ResultatLigne {
  matchId: string; journee: string; lieu: "Domicile" | "Extérieur";
  adversaire: string; adversaireId: string;
  butsMarques: number; butsEncaisses: number;
}

interface Props {
  club: Club;
  equipe?: Equipe;
  ligne?: LigneClassement;
  /** Nombre d'equipes classees dans le championnat de `ligne`. */
  totalClasses?: number;
  bilan: {
    joues: number; v: number; n: number; d: number;
    bp: number; bc: number; diff?: number; pts?: number;
    bpMoy?: number; bcMoy?: number; forme: Issue[];
  };
  resultats: ResultatLigne[];
  /** Effectif de l'equipe consultee, avec les stats de SA saison. */
  joueurs: Joueur[];
  /** Joueurs du club (toutes saisons) : sert seulement a relier un nom cite dans
   *  un rapport a sa fiche, jamais a afficher des chiffres. */
  annuaire?: Joueur[];
  rapport?: RapportScouting | null;
  /** Dispositif joue et dernier onze, d'apres les derniers matchs (jamais le dispositif par defaut de la base). */
  situation?: SituationClub | null;
  /** Mon club seulement : formation de la derniere composition enregistree (onglet Tactique). */
  planFormation?: string | null;
  isMine: boolean;
  initialTab?: Tab;
  /** Nom de la saison selectionnee (affiche en sous-titre du header). */
  saisonNom?: string | null;
  /** Saison selectionnee = active (vs historique). */
  saisonActif?: boolean;
}

const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: "overview", label: "Vue d'ensemble", icon: Star },
  { id: "effectif", label: "Effectif", icon: Users },
  { id: "matchs", label: "Matchs", icon: ArrowUpRight },
  { id: "scouting", label: "Rapport scouting", icon: FileText },
  { id: "datahub", label: "Data Hub", icon: Database },
];

// Cherche un joueur correspondant au nom/club -> renvoie son id si trouve.
function findJoueurId(joueurs: Joueur[], nom: string, prenom?: string): string | undefined {
  const norm = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const n = norm(nom);
  if (!n) return undefined;
  const p = prenom ? norm(prenom) : "";
  // 1) match exact nom + prenom
  if (p) {
    const exact = joueurs.find((j) => norm(j.nom) === n && norm(j.prenom ?? "") === p);
    if (exact) return exact.id;
  }
  // 2) match par nom de famille uniquement
  const byName = joueurs.find((j) => norm(j.nom) === n);
  if (byName) return byName.id;
  // 3) inclusion (gere les noms composes)
  return joueurs.find((j) => norm(j.nom).includes(n) || n.includes(norm(j.nom)))?.id;
}

// Composant local : nom de joueur clickable s'il existe en base.
function JoueurName({
  nom, prenom, joueurs, className = "",
}: { nom: string; prenom?: string; joueurs: Joueur[]; className?: string }) {
  const id = findJoueurId(joueurs, nom, prenom);
  const label = `${prenom ?? ""} ${nom}`.trim();
  if (!id) return <span className={className}>{label}</span>;
  return (
    <Link href={`/joueur/${id}`} className={`hover:text-accent ${className}`}>
      {label}
    </Link>
  );
}

export function ClubTabs({
  club, equipe, ligne, totalClasses, bilan, resultats, joueurs, annuaire, rapport, situation, planFormation, isMine, initialTab,
  saisonNom, saisonActif,
}: Props) {
  const [tab, setTab] = useState<Tab>(initialTab ?? "overview");
  const dispositif = dispositifAffiche(situation, isMine ? planFormation : null);

  // KPIs deriveables pour TOUS les clubs (pas seulement neuv)
  const cumulCJ = joueurs.reduce((s, j) => s + j.cartonsJaunes, 0);
  const cumulCR = joueurs.reduce((s, j) => s + j.cartonsRouges, 0);

  return (
    <div className="space-y-6 fade-up">
      {/* ============= EN-TETE COMMUN A TOUS LES ONGLETS ============== */}
      <header className="panel p-4 sm:p-6 relative overflow-hidden">
        <div className="deco-wash pointer-events-none absolute inset-0 bg-linear-to-br from-accentstrong/[0.16] via-transparent to-accent2/[0.06]" />
        <div className="pitch-lines hidden sm:block" />
        <div className="relative flex items-start gap-3 sm:gap-5 flex-wrap">
          <ClubBadge clubId={club.id} size={86} className="shrink-0 max-sm:!w-16 max-sm:!h-16" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-2xl font-bold text-ink break-words sm:text-4xl">{club.nom}</h1>
              {club.numeroFff && <span className="badge">FFF #{club.numeroFff}</span>}
              {isMine && <span className="badge badge-accent">Mon club</span>}
              {!isMine && rapport && <span className="badge badge-amber">Rapport scouting</span>}
              {saisonNom && (
                <span className={`badge ${saisonActif ? "badge-accent" : ""}`}>
                  Saison {saisonNom}{saisonActif ? " ★" : ""}
                </span>
              )}
            </div>
            {equipe && (
              <div className="text-xs text-muted mt-2">
                {equipe.categorie} · {equipe.division} · Poule {equipe.poule}
                {equipe.coach && <> · Coach {equipe.coach}</>}
                {dispositif && (
                  <> · Dispositif <span className="text-accent font-semibold" title={dispositif.detail}>{dispositif.systeme}</span>
                    {dispositif.source === "prevu" && <span className="text-faint"> (prévu)</span>}</>
                )}
              </div>
            )}
          </div>
          {ligne && (
            <div className="panel-inset px-4 py-3 text-center max-sm:flex max-sm:w-full max-sm:items-center max-sm:justify-between max-sm:gap-3 max-sm:text-left sm:px-5">
              <div className="h-section">Classement</div>
              <div className="font-display text-4xl font-black text-accent leading-none mt-1">
                {ligne.rang}<span className="text-xs text-muted font-medium">/{totalClasses ?? ligne.rang}</span>
              </div>
              <div className="text-xs text-muted mt-1">{ligne.pts} pts</div>
            </div>
          )}
        </div>

        {/* stats ligne */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-x-4 gap-y-3 mt-4 pt-4 sm:mt-5 sm:pt-5 border-t border-line relative">
          <Stat label="Joués" value={bilan.joues} />
          <Stat label="Victoires" value={bilan.v} accent="win" />
          <Stat label="Nuls" value={bilan.n} accent="draw" />
          <Stat label="Défaites" value={bilan.d} accent="loss" />
          <Stat label="BM / BC" value={`${bilan.bp} / ${bilan.bc}`} />
          <div className="col-span-2 md:col-span-1"><Stat label="Forme" value={<FormeStrip values={bilan.forme} />} /></div>
        </div>
      </header>

      {/* ============= BARRE D'ONGLETS ============= */}
      <TabBar onglets={isMine ? TABS : TABS.filter((t) => t.id !== "datahub")} actif={tab} onChange={setTab} label="Sections du club" />

      {/* ============= PANELS ============= */}
      {tab === "overview" && <OverviewPanel
        bilan={bilan} resultats={resultats} joueurs={joueurs}
        cumulCJ={cumulCJ} cumulCR={cumulCR}
        saisonActif={!!saisonActif} dispositif={dispositif} situation={situation}
      />}
      {tab === "effectif" && <EffectifPanel joueurs={joueurs} isMine={isMine} />}
      {tab === "matchs" && <MatchsPanel resultats={resultats} />}
      {tab === "datahub" && isMine && <DataHubPanel clubId={club.id} equipeId={equipe?.id} saisonId={equipe?.saisonId ?? undefined} />}
      {tab === "scouting" && <ScoutingPanel
        club={club} equipe={equipe} bilan={bilan} resultats={resultats}
        joueurs={annuaire ?? joueurs} rapport={rapport} cumulCJ={cumulCJ} cumulCR={cumulCR}
        situation={situation} dispositif={dispositif}
      />}
    </div>
  );
}

/* ============================================================ */
/*                        PANEL : Vue d'ensemble                  */
/* ============================================================ */
function OverviewPanel({
  bilan, resultats, joueurs, cumulCJ, cumulCR, saisonActif, dispositif, situation,
}: any) {
  // Les plus fatigues : ceux a menager. Sans score (pas de charge recente connue) : ecartes.
  const topFatigue = plusFatigues<Joueur>(joueurs.filter((j: Joueur) => j.matchs >= 1), 5);
  const dernier5 = resultats.slice(-5);
  return (
    <div className="grid grid-cols-12 gap-4">
      {/* KPIs */}
      <div className="col-span-12 md:col-span-8 panel p-5">
        <div className="h-section mb-3">Performances · buts par journée</div>
        {resultats.length === 0 ? (
          <p className="text-sm text-muted py-6 text-center">
            Aucune feuille de match importée pour ce club. Importez via la page « Import FMI ».
          </p>
        ) : (
          <BarsChart
            data={resultats.map((r: ResultatLigne) => ({
              label: r.journee, a: r.butsMarques, b: r.butsEncaisses,
            }))}
            legend={["Marqués", "Encaissés"]}
            afficherLegende={false}
            height={210}
          />
        )}
      </div>

      <div className="col-span-12 md:col-span-4 panel p-5">
        <div className="h-section mb-3">Indicateurs</div>
        <div className="space-y-3">
          <Mini label="Buts / match" value={bilan.bpMoy != null ? bilan.bpMoy : (bilan.joues ? +(bilan.bp / bilan.joues).toFixed(2) : 0)} />
          <Mini label="Encaissés / match" value={bilan.bcMoy != null ? bilan.bcMoy : (bilan.joues ? +(bilan.bc / bilan.joues).toFixed(2) : 0)} />
          <Mini label="Différence" value={bilan.diff ?? bilan.bp - bilan.bc} accent={bilan.bp - bilan.bc >= 0 ? "win" : "loss"} />
          <Mini label="Cartons jaunes" value={cumulCJ} accent="amber" />
          <Mini label="Cartons rouges" value={cumulCR} accent="loss" />
          <Dispositif dispositif={dispositif} situation={situation} />
        </div>
      </div>

      {/* dernier 5 resultats */}
      <div className="col-span-12 md:col-span-7 panel p-5">
        <div className="h-section mb-3">5 derniers résultats</div>
        {dernier5.length === 0 ? (
          <p className="text-sm text-muted py-4">Pas encore de résultat.</p>
        ) : (
          <table className="table-fm">
            <thead>
              <tr>
                <th>J</th><th>Lieu</th><th>Adversaire</th>
                <th>Score</th><th>Issue</th>
              </tr>
            </thead>
            <tbody>
              {dernier5.map((r: ResultatLigne) => {
                const issue = r.butsMarques > r.butsEncaisses ? "V"
                  : r.butsMarques === r.butsEncaisses ? "N" : "D";
                return (
                  <tr key={r.matchId}>
                    <td className="font-mono text-muted">{r.journee}</td>
                    <td><span className="badge">{r.lieu === "Domicile" ? "DOM" : "EXT"}</span></td>
                    <td>
                      <Link href={`/club/${r.adversaireId}`} className="font-semibold hover:text-accent">
                        {r.adversaire}
                      </Link>
                    </td>
                    <td>
                      <Link href={`/matchs/${r.matchId}`} className="font-mono font-semibold tabular-nums hover:text-accent">
                        {r.butsMarques}–{r.butsEncaisses}
                      </Link>
                    </td>
                    <td>
                      <span className={issue==="V"?"pill-v":issue==="N"?"pill-n":"pill-d"}>{issue}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* fatigue */}
      <div className="col-span-12 md:col-span-5 panel p-5">
        <div className="h-section mb-3">Fatigue à surveiller</div>
        {!saisonActif ? (
          <p className="text-sm text-muted py-4">
            La fatigue est une mesure du moment : elle n'est suivie que sur la saison en cours.
          </p>
        ) : topFatigue.length === 0 ? (
          <p className="text-sm text-muted py-4">
            Pas de charge récente connue (matchs ou séances des 4 dernières semaines).
          </p>
        ) : (
          <ul className="space-y-2">
            {topFatigue.map((j: Joueur, i: number) => (
              <li key={j.id ?? i} className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-md bg-panel2 border border-line grid place-items-center font-mono text-sm font-bold text-accent">
                  {j.numeroFavori ?? "?"}
                </div>
                <Link href={j.id ? `/joueur/${j.id}` : "#"} className="flex-1 min-w-0 hover:text-accent">
                  <div className="text-sm font-semibold truncate">{j.prenom} {j.nom}</div>
                  <div className="text-[11px] text-muted">{j.poste} · {j.matchs} mat. · {j.minutes}'</div>
                </Link>
                <FatigueBar score={j.scoreFatigue} detail={j.fatigueDetail} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ============================================================ */
/*                        PANEL : Effectif                       */
/* ============================================================ */
function EffectifPanel({ joueurs, isMine }: { joueurs: Joueur[]; isMine: boolean }) {
  const sorted = [...joueurs].sort((a, b) => b.matchs - a.matchs);
  if (sorted.length === 0) {
    return (
      <div className="panel p-8 text-center text-sm text-muted">
        Aucun joueur sur cette saison pour cette équipe. L'effectif se construit
        avec les compositions des feuilles FMI importées, ou en ajoutant des
        joueurs à la main.
      </div>
    );
  }
  return (
    <section className="panel p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="h-section">Effectif complet ({sorted.length})</div>
        {!isMine && (
          <div className="text-[11px] text-faint italic">
            Mode scouting · temps de jeu non affiché (peu fiable depuis FMI)
          </div>
        )}
      </div>
      <table className="table-fm">
        <thead>
          <tr>
            <th>#</th><th>Joueur</th><th>Poste</th>
            <th className="text-center"><Abr k="Mat." /></th><th className="text-center max-sm:hidden"><Abr k="Titu" /></th>
            {isMine && <th className="max-sm:hidden">Minutes</th>}
            {isMine && <th className="max-sm:hidden">Note</th>}<th className="max-sm:hidden">Fatigue</th>
            <th className="text-center"><Abr k="B" /></th>
            <th className="text-center max-sm:hidden"><Abr k="PD" /></th>
            <th className="text-center"><Abr k="CJ" /></th><th className="text-center"><Abr k="CR" /></th>
            <th className="max-sm:hidden">Statut</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((j, i) => (
            <tr key={j.id ?? i}>
              <td className="font-mono text-muted">{j.numeroFavori ?? "—"}</td>
              <td>
                {j.id ? (
                  <Link href={`/joueur/${j.id}`} className="font-semibold hover:text-accent">
                    {j.prenom} {j.nom}
                  </Link>
                ) : (
                  <span className="font-semibold">{j.prenom} {j.nom}</span>
                )}
              </td>
              <td><span className="badge">{j.poste ?? "—"}</span></td>
              <td className="text-center tabular-nums">{j.matchs}</td>
              <td className="text-center tabular-nums max-sm:hidden">{j.titularisations}</td>
              {isMine && <td className="tabular-nums text-muted max-sm:hidden">{j.minutes}'</td>}
              {isMine && <td className="font-semibold text-accent tabular-nums max-sm:hidden">{j.noteMoyenne?.toFixed(1)}</td>}
              <td className="max-sm:hidden">
                <FatigueBar score={j.scoreFatigue} detail={j.fatigueDetail} largeur="w-12" />
              </td>
              <td className="text-center text-accent font-mono">{j.buts || ""}</td>
              <td className="text-center text-sky font-mono max-sm:hidden">{j.passesDecisives || ""}</td>
              <td className="text-center text-amber font-mono">{j.cartonsJaunes || ""}</td>
              <td className="text-center text-danger font-mono">{j.cartonsRouges || ""}</td>
              <td className="max-sm:hidden">
                {j.statutMutation && (
                  <span className={`badge ${classeBadgeMutation(j.statutMutation)}`}>{j.statutMutation}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <LegendeColonnes abreviations={["Mat.", "Titu", "B", "PD", "CJ", "CR"]} />
    </section>
  );
}

/* ============================================================ */
/*                        PANEL : Matchs                          */
/* ============================================================ */
function MatchsPanel({ resultats }: { resultats: ResultatLigne[] }) {
  if (resultats.length === 0) {
    return (
      <div className="panel p-8 text-center text-sm text-muted">
        Aucun match en base pour ce club.
      </div>
    );
  }
  return (
    <section className="panel p-5">
      <div className="h-section mb-3">Historique complet ({resultats.length})</div>
      <table className="table-fm">
        <thead>
          <tr>
            <th>J</th><th>Lieu</th><th>Adversaire</th>
            <th>Score</th><th>Issue</th><th>Diff</th>
          </tr>
        </thead>
        <tbody>
          {resultats.map((r) => {
            const issue = r.butsMarques > r.butsEncaisses ? "V"
              : r.butsMarques === r.butsEncaisses ? "N" : "D";
            const diff = r.butsMarques - r.butsEncaisses;
            return (
              <tr key={r.matchId}>
                <td className="font-mono text-muted">{r.journee}</td>
                <td><span className="badge">{r.lieu === "Domicile" ? "DOM" : "EXT"}</span></td>
                <td>
                  <Link href={`/club/${r.adversaireId}`} className="font-semibold hover:text-accent">
                    {r.adversaire}
                  </Link>
                </td>
                <td>
                  <Link href={`/matchs/${r.matchId}`} className="font-mono font-semibold tabular-nums hover:text-accent">
                    {r.butsMarques}–{r.butsEncaisses}
                  </Link>
                </td>
                <td>
                  <span className={issue==="V"?"pill-v":issue==="N"?"pill-n":"pill-d"}>{issue}</span>
                </td>
                <td className={`text-right tabular-nums ${diff>=0?"text-win":"text-loss"}`}>
                  {diff>=0?"+":""}{diff}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/* ============================================================ */
/*                  PANEL : Rapport scouting                     */
/* ============================================================ */
function ScoutingPanel({
  club, bilan, resultats, joueurs, rapport, cumulCJ, cumulCR, situation, dispositif,
}: any) {
  // Bilan dom/ext auto-derive
  const dom = resultats.filter((r: ResultatLigne) => r.lieu === "Domicile");
  const ext = resultats.filter((r: ResultatLigne) => r.lieu === "Extérieur");
  const bilanDom = `${dom.filter((r: any) => r.butsMarques>r.butsEncaisses).length}V/${dom.filter((r: any) => r.butsMarques===r.butsEncaisses).length}N/${dom.filter((r: any) => r.butsMarques<r.butsEncaisses).length}D`;
  const bilanExt = `${ext.filter((r: any) => r.butsMarques>r.butsEncaisses).length}V/${ext.filter((r: any) => r.butsMarques===r.butsEncaisses).length}N/${ext.filter((r: any) => r.butsMarques<r.butsEncaisses).length}D`;

  // Dernier onze et dispositif : ceux des derniers matchs (feuille et dispositifs renseignes), pas les valeurs figees
  // d'un ancien rapport ni le dispositif par defaut de la base.
  const onze = (situation as SituationClub | null | undefined)?.dernierOnze ?? null;
  const formationOnze = formationDuOnze(situation);
  const couleurClub = identiteClub(club).couleurPerso;
  const titulairesTerrain = onze ? ordonnerPourTerrain(onze.titulaires) : [];
  const capitaine = onze?.titulaires.find((j) => j.capitaine);
  const contreLe = onze ? resultats.find((r: ResultatLigne) => r.matchId === onze.match.id) : null;

  return (
    <div className="space-y-6">
      {/* Bandeau commentaires (si rapport) */}
      {rapport?.commentaires && (
        <div className="panel p-4 border-l-2 border-amber">
          <div className="h-section mb-1">Commentaires staff</div>
          <p className="text-sm text-ink leading-relaxed">{rapport.commentaires}</p>
          <div className="text-[10px] text-faint mt-2">
            Rapport du {rapport.date} · {rapport.auteur}
          </div>
        </div>
      )}

      {/* KPIs scouting */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Kpi label="Buts marqués" value={bilan.bp} sub={`${(bilan.bp/Math.max(bilan.joues,1)).toFixed(2)} / match`}/>
        <Kpi label="Buts encaissés" value={bilan.bc} sub={`${(bilan.bc/Math.max(bilan.joues,1)).toFixed(2)} / match`}/>
        <Kpi label="Cartons jaunes" value={cumulCJ} sub="cumul saison" accent="amber"/>
        <Kpi label="Cartons rouges" value={cumulCR} sub="cumul saison" accent="loss"/>
      </section>

      {/* Dispositif + suspendus/cles */}
      <section className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-4 panel p-5">
          <div className="h-section mb-3">Dispositif</div>
          <Dispositif dispositif={dispositif} situation={situation} grand />
          {(capitaine || rapport?.capitaine) && (
            <div className="text-xs text-muted mt-2">
              Capitaine au dernier match : <span className="text-ink font-semibold">{capitaine ? `${capitaine.prenom ?? ""} ${nomDeFamille(capitaine.nom)}`.trim() : rapport.capitaine}</span>
            </div>
          )}

          {rapport?.joueursSuspendus?.length > 0 && (
            <>
              <div className="h-section mt-5 mb-2 flex items-center gap-1.5">
                <AlertTriangle size={11} className="text-danger"/> Suspendus
              </div>
              <ul className="space-y-1">
                {rapport.joueursSuspendus.map((s: string) => (
                  <li key={s} className="flex items-center gap-2 text-sm">
                    <X size={12} className="text-danger"/>
                    <JoueurName nom={s.split(" ").slice(0,-1).join(" ")} prenom={s.split(" ").slice(-1)[0]} joueurs={joueurs}/>
                  </li>
                ))}
              </ul>
            </>
          )}

          {rapport?.joueursCles?.length > 0 && (
            <>
              <div className="h-section mt-5 mb-2 flex items-center gap-1.5">
                <Star size={11} className="text-amber"/> Joueurs clés
              </div>
              <ul className="space-y-1">
                {rapport.joueursCles.map((s: string) => (
                  <li key={s} className="flex items-center gap-2 text-sm">
                    <Check size={12} className="text-accent"/>
                    <JoueurName nom={s.split(" ").slice(0,-1).join(" ")} prenom={s.split(" ").slice(-1)[0]} joueurs={joueurs}/>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {onze ? (
          <div className="col-span-12 lg:col-span-8">
            {formationOnze ? (
              <div className="mx-auto max-w-[380px]">
              <Pitch
                formation={formationOnze.formation}
                joueurs={titulairesTerrain.slice(0, 11).map((j): JoueurTerrain => ({
                  numero: j.numero, nom: nomDeFamille(j.nom), capitaine: j.capitaine,
                }))}
                titre={`Dernier onze · ${libelleFormation(formationOnze.formation)}${formationOnze.exact ? "" : " (probable)"}`}
                couleur={couleurClub ?? undefined}
                encre={couleurClub ? encreSur(couleurClub) : undefined}
              />
              </div>
            ) : (
              <div className="panel p-5">
                <div className="h-section mb-3">Dernier onze</div>
                <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                  {titulairesTerrain.map((j) => (
                    <li key={`${j.numero}-${j.nom}`} className="flex items-center gap-3 border-b border-line py-1.5 text-sm">
                      <span className="badge w-10 justify-center">{j.poste ?? j.numero}</span>
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{`${j.prenom ?? ""} ${nomDeFamille(j.nom)}`.trim()}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[11px] text-muted">Dispositif non renseigné : le onze est présenté sans terrain plutôt que d'en supposer un.</p>
              </div>
            )}
            <p className="mt-2 text-[11px] text-muted">
              Feuille du {onze.match.date ?? "dernier match"}
              {contreLe ? <> contre <Link href={`/club/${contreLe.adversaireId}`} className="text-accent hover:underline">{contreLe.adversaire}</Link></> : null}
              {" "}({onze.match.bp}-{onze.match.bc}, {onze.match.domicile ? "domicile" : "extérieur"}).
              {formationOnze && !formationOnze.exact && " Dispositif probable : il n'est pas renseigné pour ce match."}
            </p>
          </div>
        ) : (
          <div className="col-span-12 lg:col-span-8 panel p-5 flex items-center justify-center">
            <p className="text-sm text-muted text-center">
              Pas de composition récente pour ce club.<br/>
              Importez une feuille FMI pour générer le dernier onze.
            </p>
          </div>
        )}
      </section>

      {/* Forces & faiblesses (uniquement si rapport) */}
      {(rapport?.forces?.length || rapport?.faiblesses?.length) && (
        <section className="grid grid-cols-12 gap-4">
          {rapport?.forces?.length > 0 && (
            <div className="col-span-12 md:col-span-6 panel p-5">
              <div className="h-section mb-3 flex items-center gap-1.5">
                <ArrowUpRight size={12} className="text-accent"/> Forces
              </div>
              <ul className="space-y-2.5">
                {rapport.forces.map((f: string) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <span className="w-1 h-1 mt-2 bg-accent rounded-full shrink-0"/>
                    <span className="text-ink">{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {rapport?.faiblesses?.length > 0 && (
            <div className="col-span-12 md:col-span-6 panel p-5">
              <div className="h-section mb-3 flex items-center gap-1.5">
                <ArrowDownRight size={12} className="text-danger"/> Faiblesses
              </div>
              <ul className="space-y-2.5">
                {rapport.faiblesses.map((f: string) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <span className="w-1 h-1 mt-2 bg-danger rounded-full shrink-0"/>
                    <span className="text-ink">{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Bilan dom / ext */}
      <section className="grid grid-cols-12 gap-4">
        <div className="col-span-12 md:col-span-6 panel p-5">
          <div className="h-section mb-3">Bilan domicile ({dom.length} matchs)</div>
          <div className="font-display text-2xl font-bold">{bilanDom}</div>
        </div>
        <div className="col-span-12 md:col-span-6 panel p-5">
          <div className="h-section mb-3">Bilan extérieur ({ext.length} matchs)</div>
          <div className="font-display text-2xl font-bold">{bilanExt}</div>
        </div>
      </section>

      {/* Resultats par journee */}
      {resultats.length > 0 && (
        <section className="panel p-5">
          <div className="h-section mb-3">Résultats par journée</div>
          <BarsChart
            data={resultats.map((m: ResultatLigne) => ({
              label: m.journee, a: m.butsMarques, b: m.butsEncaisses,
            }))}
            legend={["Marqués", "Encaissés"]}
            afficherLegende={false}
            height={200}
          />
        </section>
      )}

      {/* Derniere composition detaillee */}
      {onze && (
        <section className="panel p-5">
          <div className="h-section mb-3">Dernière composition</div>
          <table className="table-fm">
            <thead>
              <tr><th>#</th><th>Joueur</th><th>Poste</th><th>Rôle</th></tr>
            </thead>
            <tbody>
              {[...onze.titulaires.map((j) => ({ j, titulaire: true })), ...onze.remplacants.map((j) => ({ j, titulaire: false }))].map(({ j, titulaire }) => {
                const label = `${j.prenom ?? ""} ${nomDeFamille(j.nom)}`.trim();
                return (
                  <tr key={`${titulaire ? "t" : "r"}-${j.numero}-${j.nom}`}>
                    <td className="font-mono text-muted">{j.numero}</td>
                    <td className="font-semibold">
                      {j.joueurId ? <Link href={`/joueur/${j.joueurId}`} className="hover:text-accent">{label}</Link> : label}
                    </td>
                    <td className="text-xs text-muted">{j.poste ?? "—"}</td>
                    <td>
                      {j.capitaine ? <span className="badge badge-amber">Capitaine</span>
                        : titulaire ? <span className="badge badge-accent">Titulaire</span>
                        : j.minutes > 0 ? <span className="badge">Remplaçant · {j.minutes}'</span>
                        : <span className="badge text-faint">Banc</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

/**
 * Dispositif d'une equipe : celui qu'on connait et d'ou il vient, ou l'invitation a le renseigner. Jamais un
 * dispositif par defaut.
 */
function Dispositif({
  dispositif, situation, grand = false,
}: { dispositif: DispositifAffiche | null; situation?: SituationClub | null; grand?: boolean }) {
  if (dispositif) {
    const p = situation?.systeme.probable;
    return grand ? (
      <div>
        <div className="font-display text-4xl font-black text-accent">{dispositif.systeme}</div>
        <div className="mt-1 text-xs text-muted">
          {dispositif.source === "prevu" ? "Prévu : " : ""}{dispositif.detail}
          {dispositif.source !== "prevu" && p && p.alternatives.length > 0 && (
            <> · sinon {p.alternatives.map((a) => `${a.systeme} (${a.poids} %)`).join(", ")}</>
          )}
        </div>
      </div>
    ) : (
      <div className="flex items-center justify-between border-b border-line/60 pb-2 last:border-0">
        <span className="text-xs text-muted">Dispositif{dispositif.source === "prevu" ? " prévu" : ""}</span>
        <span className="font-display font-bold tabular-nums text-accent" title={dispositif.detail}>{dispositif.systeme}</span>
      </div>
    );
  }
  const dernier = situation?.systeme.dernierMatchId;
  const lien = dernier && (
    <> <Link href={`/matchs/${dernier}`} className="text-accent underline underline-offset-2">Le renseigner sur le dernier match</Link>.</>
  );
  return grand ? (
    <p className="text-sm text-muted">
      Aucun dispositif renseigné{situation ? ` (${situation.systeme.matchs} match${situation.systeme.matchs > 1 ? "s" : ""} joué${situation.systeme.matchs > 1 ? "s" : ""})` : ""} :
      la feuille de match n'en contient pas, il se saisit sur la fiche d'un match.{lien}
    </p>
  ) : (
    <div className="flex items-center justify-between border-b border-line/60 pb-2 last:border-0">
      <span className="text-xs text-muted">Dispositif</span>
      <span className="text-xs text-faint">{lien ? <>non renseigné · {lien}</> : "non renseigné"}</span>
    </div>
  );
}

/* ----- petits sous-composants ----- */
function Stat({
  label, value, accent,
}: { label: string; value: React.ReactNode; accent?: "win"|"draw"|"loss" }) {
  const color =
    accent==="win"?"text-win":accent==="draw"?"text-draw":accent==="loss"?"text-loss":"text-ink";
  return (
    <div>
      <div className="stat-label">{label}</div>
      <div className={`font-display text-xl font-bold mt-1 ${color} tabular-nums`}>{value}</div>
    </div>
  );
}
function Mini({ label, value, accent }: { label: string; value: any; accent?: string }) {
  const c = accent === "amber" ? "text-amber"
    : accent === "loss" ? "text-loss"
    : accent === "win" ? "text-win"
    : accent === "accent" ? "text-accent" : "text-ink";
  return (
    <div className="flex items-center justify-between border-b border-line/60 pb-2 last:border-0">
      <span className="text-xs text-muted">{label}</span>
      <span className={`font-display font-bold tabular-nums ${c}`}>{value}</span>
    </div>
  );
}
function Kpi({ label, value, sub, accent }: any) {
  const c = accent==="amber"?"text-amber":accent==="loss"?"text-loss":"text-ink";
  return (
    <div className="stat-tile">
      <span className="stat-label">{label}</span>
      <div className={`stat-value tabular-nums ${c}`}>{value}</div>
      {sub && <div className="stat-suffix">{sub}</div>}
    </div>
  );
}
