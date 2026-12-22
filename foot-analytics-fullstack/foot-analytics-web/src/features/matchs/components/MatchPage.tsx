// src/features/matchs/components/MatchPage.tsx
//
// Page detail d'un match. Pour la FMI importee, on dispose des compositions
// completes des 2 equipes + toute la timeline (cartons, remplacements, blessures).

import { notFound } from "next/navigation";
import Link from "next/link";
import { ClipboardCheck, Radio, Target } from "lucide-react";

import { api } from "@/shared/lib/api";
import { getOwnClubIdServer } from "@/features/equipes/lib/own-club";
import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { ordonnerOnze } from "@/features/matchs/lib/onze";
import { dateLongueFr } from "@/features/matchs/lib/matchs-equipe";
import { minuteFait, phraseFait } from "@/features/matchs/lib/feuille-terrain";
import { Carton } from "@/shared/ui/FaitsMatch";
import { PitchHeatmap } from "@/shared/ui/Charts";
import { PlanRealise } from "@/features/tactique/components/PlanRealise";
import type { EvenementMatch } from "@/shared/lib/types";

import { ArbitresMatchBlock } from "./ArbitresMatchBlock";
import { FeuilleTerrain } from "./FeuilleTerrain";
import { IconeFait } from "./IconeFait";
import { MatchActions } from "./MatchActions";
import { SystemeMatch } from "./SystemeMatch";
import { libelleFormation } from "@/shared/lib/formation";
import { LienRetour } from "@/features/shell/components/LienRetour";

/** Un match sans feuille n'a pas de score : le statut remplace le "resultat final". */
const LIBELLE_STATUT: Record<string, string> = { prevu: "À venir", a_venir: "À venir", reporte: "Reporté", annule: "Annulé" };

export default async function MatchDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: matchId } = await params;
  const ownClubId = await getOwnClubIdServer();
  const match = await api.match(matchId);
  if (!match) notFound();
  // Seuls les joueurs des deux clubs du match sont utiles : charger tout le fichier joueurs pesait
  // pres de 800 Ko a chaque ouverture de fiche.
  const [CLUBS, joueursDom, joueursExt, arbitresLiens, staffLiens] = await Promise.all([
    api.clubs(), api.joueurs(match.clubDom), api.joueurs(match.clubExt), api.arbitresForMatch(matchId),
    api.coachsForMatch(matchId),
  ]);
  const peutNoter = match.clubDom === ownClubId || match.clubExt === ownClubId;
  // Match d'un autre club (ou d'une equipe qui ne m'est pas attribuee) : les dispositifs deja saisis sont en lecture.
  const verrouille = match.droits?.dispositifs === "renseigner";
  // Match de mon club pas encore joue : on propose le rapport de preparation contre l'adversaire.
  const statut: string = (match as any).statut ?? "joue";
  const aPreparer = peutNoter && ["prevu", "a_venir"].includes(statut);
  const adversaireId = match.clubDom === ownClubId ? match.clubExt : match.clubDom;
  // Plan prepare contre feuille jouee : seulement pour un match de mon club deja joue.
  const monEquipeId = match.clubDom === ownClubId ? match.equipeDomId : match.clubExt === ownClubId ? match.equipeExtId : null;
  const planRealise = peutNoter && monEquipeId && statut === "joue" ? await api.planContreRealise(monEquipeId, match.id) : null;

  // Le backend renvoie `compositions` avec un champ `cote` ('dom'|'ext').
  // Les donnees de demo exposent deja `compoDom`/`compoExt`. On normalise.
  const compoDom =
    (match as any).compoDom ??
    (match.compositions ?? []).filter((c: any) => c.cote === "dom");
  const compoExt =
    (match as any).compoExt ??
    (match.compositions ?? []).filter((c: any) => c.cote === "ext");
  const m = { ...match, compoDom, compoExt } as any;

  const fallbackClub = (id: string) => ({
    id, nom: id, abbr: (id || "?").slice(0, 3).toUpperCase(), couleur: "#5ab8ff",
  });
  const dom = CLUBS.find((c) => c.id === m.clubDom) ?? fallbackClub(m.clubDom);
  const ext = CLUBS.find((c) => c.id === m.clubExt) ?? fallbackClub(m.clubExt);

  // Carton(s) par joueur, pour affichage sur le terrain
  const cartonsParJoueur = new Map<string, "jaune" | "rouge">();
  for (const e of m.evenements ?? []) {
    if (e.type === "carton") {
      const prev = cartonsParJoueur.get(e.joueur);
      // si deja jaune et nouveau jaune -> rouge ; sinon prendre le plus severe
      const couleur = e.sousType as "jaune" | "rouge";
      const sev = couleur === "rouge" || prev === "jaune" ? "rouge" : "jaune";
      cartonsParJoueur.set(e.joueur, sev as any);
    }
  }

  // Le gardien (maillot 1 ou 16) en premier : le terrain range les joueurs dans l'ordre de la liste, le gardien au but.
  const titulairesDom = ordonnerOnze((m.compoDom ?? []).filter((p: any) => p.titulaire));
  const titulairesExt = ordonnerOnze((m.compoExt ?? []).filter((p: any) => p.titulaire));

  // Seulement ce que le terrain dessine : ces objets partent au navigateur.
  const clubTerrain = (c: any) => ({ id: c.id, nom: c.nom, couleur: c.couleur, couleur2: c.couleur2 });
  const titulairesTerrain = (onze: any[]) => onze.map((p) => ({
    numero: p.numero, nom: p.nom, prenom: p.prenom, capitaine: !!p.capitaine, carton: cartonsParJoueur.get(`${p.nom} ${p.prenom}`),
  }));

  // Arbitre principal : lien vers sa fiche quand la FMI l'a rattache a un arbitre.
  const arbitrePrincipal = (arbitresLiens as any[]).find(
    (l) => l.role === "principal" && l.arbitre?.id,
  )?.arbitre;

  // Libelles tolerants aux champs vides (FMI incomplete, match saisi a la main).
  const dispositif = (f?: string | null) => (f ? `, ${libelleFormation(f)}` : "");
  const libelleCompetition = [m.competition, m.poule ? `Poule ${m.poule}` : null]
    .filter(Boolean).join(", ") || "—";

  // Heatmap ILLUSTRATIVE (matrice fixe, pas calculee depuis les evenements)
  const heatmap = [
    [0,1,2,1],
    [1,2,4,3],
    [2,5,7,5],
    [1,3,5,4],
    [0,1,2,1],
  ];

  return (
    <div className="space-y-6 fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LienRetour repli="/matchs" libelle="aux matchs" />
        <div className="flex flex-wrap items-center gap-2">
          {/* Un seul point d'entree : « Direct ». Il mene a l'avant-match tant que le onze n'est pas fait, puis au direct, puis a l'apres-match. */}
          {peutNoter && match.droits?.modifier !== false && statut !== "reporte" && statut !== "annule" && (
            <Link href={`/matchs/${match.id}/direct`} className="btn btn-primary" data-testid="ouvrir-direct">
              <Radio size={12}/> Direct
            </Link>
          )}
          {aPreparer && match.droits?.modifier !== false && (
            <Link href={`/matchs/${match.id}/avant`} className="btn text-xs" data-testid="ouvrir-avant-match">
              Avant-match
            </Link>
          )}
          {aPreparer && (
            <Link href={`/rapports/prematch/${adversaireId}?matchId=${match.id}`} className="btn btn-primary text-xs">
              <Target size={12}/> Rapport pré-match
            </Link>
          )}
          {/* Modifier / supprimer : seulement si l'API l'autorise (un match d'un autre club se consulte, il ne se modifie pas). */}
          {match.droits?.modifier !== false && <MatchActions match={match}/>}
        </div>
      </div>

      {/* En-tete match */}
      <header className="panel p-5 sm:px-6">
        <h1 className="sr-only">{dom.nom} contre {ext.nom}</h1>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
          <Link href={`/club/${dom.id}`} className="flex min-w-0 items-center gap-4 hover:text-accent max-sm:flex-col max-sm:gap-2 max-sm:text-center">
            <ClubBadge clubId={dom.id} size={44}/>
            <span className="min-w-0 max-w-full">
              <span className="block font-display text-base font-bold leading-tight text-ink break-words sm:text-[22px]">{dom.nom}</span>
              <span className="mt-0.5 block text-[13px] text-muted">Recevant{dispositif(m.formationDom)}</span>
            </span>
          </Link>
          <div className="text-center font-display text-[40px] font-bold leading-none tabular-nums text-ink sm:text-[56px]">
            {LIBELLE_STATUT[statut]
              ? <span className="text-xl text-muted sm:text-2xl">{LIBELLE_STATUT[statut]}</span>
              : <>{m.scoreDom}<span className="mx-2 text-faint sm:mx-3">–</span>{m.scoreExt}</>}
          </div>
          <Link href={`/club/${ext.id}`} className="flex min-w-0 items-center justify-end gap-4 text-right hover:text-accent max-sm:flex-col-reverse max-sm:justify-end max-sm:gap-2 max-sm:text-center">
            <span className="min-w-0 max-w-full">
              <span className="block font-display text-base font-bold leading-tight text-ink break-words sm:text-[22px]">{ext.nom}</span>
              <span className="mt-0.5 block text-[13px] text-muted">Visiteur{dispositif(m.formationExt)}</span>
            </span>
            <ClubBadge clubId={ext.id} size={44}/>
          </Link>
        </div>

        {/* La feuille en une ligne, sous le score */}
        <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-2 border-t border-line pt-4 text-sm">
          <Meta label="Date" value={[dateLongueFr(m.date), m.heure].filter(Boolean).join(", ") || "—"}/>
          <Meta label="Terrain" value={m.terrain ?? "—"}/>
          <Meta label="Arbitre" value={
            arbitrePrincipal
              ? <Link href={`/arbitres/${arbitrePrincipal.id}`} className="hover:text-accent">{m.arbitre ?? arbitrePrincipal.nom}</Link>
              : (m.arbitre ?? "—")
          }/>
          <Meta label="N° FMI" value={m.numeroFmi ?? "—"}/>
          <Meta label="Compétition" value={libelleCompetition}/>
        </dl>
      </header>

      {/* Le fil du match et les deux onze sur un seul terrain */}
      <FeuilleTerrain
        dom={{ club: clubTerrain(dom), formation: m.formationDom || null, titulaires: titulairesTerrain(titulairesDom) }}
        ext={{ club: clubTerrain(ext), formation: m.formationExt || null, titulaires: titulairesTerrain(titulairesExt) }}
        evenements={m.evenements ?? []}
      />

      {/* Systemes de jeu : saisie du staff (la FMI n'en contient pas), base de la prediction du systeme adverse */}
      {statut === "joue" && (
        <section className="panel p-5" aria-labelledby="systemes-match">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="systemes-match" className="font-display text-xl font-bold text-ink">Systèmes de jeu</h2>
            <span className="text-[11px] text-faint">
              renseignés par le staff : la feuille de match n'en contient pas. Ils servent à prédire le système du prochain adversaire.
              {verrouille && " Sur ce match, tu peux renseigner un système vide ; un système déjà saisi ne se corrige que depuis un club du match."}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            <SystemeMatch matchId={m.id} cote="dom" valeur={m.formationDom ?? null} equipe={dom.nom} verrouille={verrouille} />
            <SystemeMatch matchId={m.id} cote="ext" valeur={m.formationExt ?? null} equipe={ext.nom} verrouille={verrouille} />
          </div>
        </section>
      )}

      {/* Plan de jeu prepare contre feuille de match */}
      {planRealise?.etat === "ok" && (
        <section className="panel p-5" aria-labelledby="plan-realise">
          <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="plan-realise" className="font-display text-xl font-bold text-ink">Plan contre réalisé</h2>
            <span className="text-[11px] text-faint">le onze préparé dans l'onglet Tactique, compare à la feuille de match</span>
          </div>
          <PlanRealise donnees={planRealise} />
        </section>
      )}
      {planRealise?.etat === "pas_de_plan" && (
        <p className="flex items-center gap-2 px-1 text-xs text-faint">
          <ClipboardCheck size={13} aria-hidden /> Aucun plan de jeu n'avait été préparé pour ce match.
          <Link href="/tactique" className="text-accent hover:underline">Préparer le prochain</Link>
        </p>
      )}

      {/* Bancs */}
      <section className="grid grid-cols-12 gap-4">
        <BancCard club={dom} compo={m.compoDom!.filter((p: any) => !p.titulaire)} cartons={cartonsParJoueur}/>
        <BancCard club={ext} compo={m.compoExt!.filter((p: any) => !p.titulaire)} cartons={cartonsParJoueur}/>
      </section>

      {/* Timeline + heatmap */}
      <section className="grid grid-cols-12 items-start gap-4">
        <div className="col-span-12 lg:col-span-7 panel p-5">
          <h2 className="mb-2 font-display text-xl font-bold text-ink">Chronologie du match</h2>
          <Timeline events={m.evenements ?? []} domNom={dom.abbr} extNom={ext.abbr}/>
        </div>
        <div className="col-span-12 lg:col-span-5 panel p-5">
          <h2 className="mb-3 flex flex-wrap items-center gap-2 font-display text-xl font-bold text-ink">
            Heatmap pression, zones du terrain
            <span className="badge badge-amber">Illustratif</span>
          </h2>
          <div className="mx-auto max-w-[320px]"><PitchHeatmap matrix={heatmap}/></div>
          <p className="text-[11px] text-muted mt-2">
            Données illustratives : cette carte n'est pas calculée à partir du
            match. Elle sera dérivée des événements quand le module xT sera branche.
          </p>
        </div>
      </section>

      {/* Tableau complet compos */}
      <section className="grid grid-cols-12 gap-4">
        <CompoTable club={dom} compo={m.compoDom!}
          joueurs={joueursDom}
          cartons={cartonsParJoueur}/>
        <CompoTable club={ext} compo={m.compoExt!}
          joueurs={joueursExt}
          cartons={cartonsParJoueur}/>
      </section>

      <ArbitresMatchBlock liens={arbitresLiens as any} peutNoter={peutNoter}/>

      {/* Encadrement : educateurs / dirigeants releves sur la FMI */}
      {(staffLiens as any[]).length > 0 && (
        <section className="panel p-5">
          <h2 className="mb-3 font-display text-xl font-bold text-ink">Encadrement</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {([["dom", dom], ["ext", ext]] as const).map(([cote, club]) => (
              <div key={cote}>
                <div className="text-[10px] uppercase tracking-wider text-faint mb-1">{club.nom}</div>
                <ul className="space-y-1 text-sm">
                  {(staffLiens as any[]).filter((l) => l.cote === cote).map((l) => (
                    <li key={l.id} className="flex items-center gap-2">
                      {l.coach?.id
                      ? <Link href={`/coachs/${l.coach.id}`} className="text-ink hover:text-accent hover:underline">{l.coach.prenom} {l.coach.nom}</Link>
                      : <span className="text-ink">{l.coach?.prenom} {l.coach?.nom}</span>}
                      <span className="badge">{l.fonctions}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ---- sous-composants ---- */
function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-1.5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{value}</dd>
    </div>
  );
}
function BancCard({ club, compo, cartons }: any) {
  return (
    <div className="col-span-12 md:col-span-6 panel p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-3">
        <ClubBadge clubId={club.id} size={20}/>
        <h2 className="font-display text-xl font-bold text-ink">Banc, {club.nom}</h2>
      </div>
      <div className="flex flex-wrap gap-2">
        {compo.map((p: any) => {
          const carton = cartons?.get(`${p.nom} ${p.prenom}`) as "jaune" | "rouge" | undefined;
          return (
            <span key={p.numero} className="badge inline-flex items-center gap-1.5">
              #{p.numero} {p.nom}
              {carton && <Carton couleur={carton} libelle={`Carton ${carton}`} className="!h-[11px] !w-2" />}
            </span>
          );
        })}
      </div>
    </div>
  );
}
function CompoTable({ club, compo, joueurs, cartons }: any) {
  const norm = (s: string) =>
    (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const findId = (nom: string, prenom?: string) => {
    const n = norm(nom);
    if (!n) return undefined;
    const p = prenom ? norm(prenom) : "";
    if (p) {
      const exact = joueurs.find((j: any) => norm(j.nom) === n && norm(j.prenom ?? "") === p);
      if (exact) return exact.id;
    }
    return joueurs.find((j: any) => norm(j.nom) === n)?.id;
  };
  return (
    <div className="col-span-12 md:col-span-6 panel p-5">
      <div className="flex items-center gap-2 mb-3">
        <ClubBadge clubId={club.id} size={20}/>
        <h2 className="font-display text-xl font-bold text-ink">Composition, {club.nom}</h2>
      </div>
      <table className="table-fm table-fm-compact">
        <thead>
          <tr><th>#</th><th>Joueur</th><th className="hidden sm:table-cell">Licence</th><th>Statut</th></tr>
        </thead>
        <tbody>
          {compo.map((p: any) => {
            const id = findId(p.nom, p.prenom);
            const carton = cartons?.get(`${p.nom} ${p.prenom}`) as "jaune" | "rouge" | undefined;
            return (
              <tr key={p.numero}>
                <td className="font-mono text-muted">{p.numero}</td>
                <td className="font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    {id ? (
                      <Link href={`/joueur/${id}`} className="hover:text-accent">
                        {p.prenom} {p.nom}
                      </Link>
                    ) : (
                      <>{p.prenom} {p.nom}</>
                    )}
                    {carton && <Carton couleur={carton} libelle={`Carton ${carton}`} />}
                    {p.capitaine && <span className="ml-1 badge badge-amber">C</span>}
                  </span>
                </td>
                <td className="hidden sm:table-cell text-[11px] font-mono text-faint">{p.licence}</td>
                <td>
                  <span className={`badge ${p.titulaire ? "badge-accent" : ""}`}>
                    {p.titulaire ? "Titulaire" : "Remplaçant"}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Timeline({ events, domNom, extNom }: { events: EvenementMatch[]; domNom: string; extNom: string }) {
  // Ordre chronologique (minute puis temps additionnel) : l'ordre de stockage
  // suit les tableaux de la FMI (cartons, puis remplacements...), pas le match.
  const tries = [...events].sort(
    (a, b) => (a.minute ?? 0) - (b.minute ?? 0) || (a.arret ?? 0) - (b.arret ?? 0),
  );
  if (tries.length === 0) return <p className="py-4 text-sm text-muted">Aucun fait relevé sur la feuille.</p>;
  return (
    <ul className="divide-y divide-line">
      {tries.map((e, i) => (
        <li key={i} className="flex items-start gap-3 py-2.5">
          <span className="w-12 shrink-0 text-sm tabular-nums text-muted">{minuteFait(e)}</span>
          <span className="flex h-5 w-6 shrink-0 items-center justify-center"><IconeFait fait={e} /></span>
          <span className="min-w-0 flex-1 text-sm">
            <span className="text-ink">{phraseFait(e)}</span>
            {e.motif && <span className="block text-[13px] text-muted">{e.motif}</span>}
          </span>
          <span className="shrink-0 text-[13px] text-muted">{e.equipe === "dom" ? domNom : extNom}</span>
        </li>
      ))}
    </ul>
  );
}
