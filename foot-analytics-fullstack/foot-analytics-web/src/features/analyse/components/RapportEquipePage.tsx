// src/features/analyse/components/RapportEquipePage.tsx
//
// Rapport d'analyse d'equipe genere depuis le backend
// (/api/analyse/club/:clubId?equipeId=&saisonId=), restreint a l'equipe du club
// consultee sur la saison choisie dans le selecteur.
//
// Lecture en trois temps : ce qu'il faut retenir (constats ecrits par le moteur de
// tendances), les courbes de dynamique (forme, attaque, defense, lieux, adversaires,
// discipline), puis le detail de l'effectif (joueurs cles, rotation, compo, staff, impact).

import { Cartons } from "@/shared/ui/FaitsMatch";
import { Abr, LegendeColonnes } from "@/shared/ui/LegendeColonnes";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";

import { api } from "@/shared/lib/api";
import { getOwnSaisonIdServer } from "@/features/equipes/lib/own-equipe";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";
import { equipeConsultee } from "@/features/equipes/lib/equipe-consultee";
import type { PerimetreRapport, StabiliteRapport, Tendances } from "@/features/analyse/lib/analyse-types";
import { LIBELLE_SENS, libelleSerie, serieFavorable } from "@/features/analyse/lib/tendances-format";
import { COULEUR_NIVEAU, LIBELLE_NIVEAU, niveauFatigue } from "@/features/joueurs/lib/fatigue";
import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { DonutStat } from "@/shared/ui/Charts";
import { OngletsDossier } from "@/features/rapports/components/OngletsDossier";
import { verdictPage } from "@/features/shell/lib/garde-page";
import { AideDecision } from "@/features/legal/components/AideDecision";
import { InfoScore } from "@/features/transparence/components/InfoScore";

import { CourbeGlissante } from "./CourbeGlissante";
import { InsightsGrid } from "./InsightsGrid";
import { ComparatifForme } from "./ComparatifForme";
import { ProfilCard } from "./ProfilCard";
import { LieuxCard } from "./LieuxCard";
import { NiveauCard } from "./NiveauCard";
import { JeuEquipeSection } from "@/features/analyse-jeu/components/JeuEquipeSection";
import { MomentsButs } from "./MomentsButs";
import { DisciplineCard } from "./DisciplineCard";
import { RotationCard } from "./RotationCard";
import { PastilleSens } from "./PastilleSens";
import { LienRetour } from "@/features/shell/components/LienRetour";
import { dateCourteFr, libelleJournee } from "@/features/matchs/lib/matchs-equipe";
import { BandeChiffres } from "@/shared/ui/BandeChiffres";

export default async function RapportEquipe({
  params,
}: { params: Promise<{ clubId: string }> }) {
  const { clubId: idClub } = await params;
  const idSaisonChoisie = await getOwnSaisonIdServer();
  // Saison et equipe : sans elles le rapport melangerait Seniors, U20 et toutes
  // les saisons. La saison suit le selecteur, l'equipe le championnat de mon equipe.
  const [saisons, equipes, matchs, clubs] = await Promise.all([api.saisons(), api.equipes(), api.matchs(), api.clubs()]);
  const saison = saisons.find((s: any) => s.id === idSaisonChoisie)
    ?? saisons.find((s: any) => s.actif) ?? null;
  const { equipe: maEquipe } = await resolveEquipePropre({ equipes, saisons, matchs });
  const equipe = equipeConsultee({ equipes, clubId: idClub, saisonId: saison?.id ?? null, maEquipe });
  const [rapport, prematch] = await Promise.all([
    api.analyseClub(idClub, { equipeId: equipe?.id, saisonId: saison?.id }),
    verdictPage("/rapports/prematch"),
  ]);
  if (!rapport) notFound();

  const t: Tendances = rapport.tendances;
  const perimetre: PerimetreRapport = rapport.perimetre;
  const stabilite: StabiliteRapport = rapport.stabilite;
  const noms: Record<string, string> = Object.fromEntries(clubs.map((c) => [c.id, c.nom]));
  const jugeable = t.forme.sens !== "insuffisant";
  const niveauFatigueEquipe = niveauFatigue(rapport.fatigueMoy);
  const courbeOk = jugeable && t.courbe.length >= 3;
  const yButs = Math.max(2, Math.ceil(Math.max(...t.courbe.flatMap((p) => [p.bpGlissant, p.bcGlissant]), 0) / 2) * 2);
  const recordsNotables = t.series.records.filter((r) => r.longueur >= 3);

  const ancres = [
    t.insights.length > 0 && ["constats", "Constats"],
    courbeOk && ["forme", "Dynamique"],
    courbeOk && ["buts", "Attaque et défense"],
    ["contexte", "Contexte"],
    ["discipline", "Discipline"],
    rapport.faiblesses.length > 0 && ["points", "Points d'attention"],
    ["effectif", "Effectif"],
    rapport.coachs?.length > 0 && ["staff", "Staff"],
    ["joueurs", "Impact joueurs"],
  ].filter(Boolean) as [string, string][];

  return (
    <div className="space-y-6 fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LienRetour repli="/rapports" libelle="aux rapports" />
        <OngletsDossier clubId={idClub} courant="equipe" monClub={maEquipe?.clubId === idClub} prematchOuvert={prematch.restriction === null} />
        <span className="badge">{rapport.matchsAnalyses} matchs analysés</span>
      </div>

      <header className="flex items-center gap-4">
        <ClubBadge clubId={rapport.clubId} size={64}/>
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold text-ink leading-tight">{rapport.clubNom}</h1>
          <p className="mt-1 text-sm text-muted">
            Rapport d'équipe ·{" "}
            {perimetre.equipeNom
              ? <>{perimetre.equipeNom}{perimetre.competition ? ` · ${perimetre.competition}` : ""} · </>
              : equipe && <>{equipe.categorie} {equipe.division}{equipe.poule ? ` · Poule ${equipe.poule}` : ""} · </>}
            {perimetre.saisonNom ? <>saison {perimetre.saisonNom}{perimetre.saisonActive ? "" : " (terminée)"}</> : "toutes saisons"}
          </p>
          {jugeable && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <PastilleSens sens={t.forme.sens} libelle={`Points : ${LIBELLE_SENS[t.forme.sens].toLowerCase()}`} />
              {t.series.enCours.slice(0, 1).map((s) => (
                <span key={s.type} className={`text-[13px] font-medium ${serieFavorable(s.type) ? "text-win" : "text-loss"}`}>{libelleSerie(s.type, s.longueur)}</span>
              ))}
            </div>
          )}
        </div>
      </header>

      <BandeChiffres aria-label="Scores de l'équipe" chiffres={[
        { label: <>Danger <InfoScore id="danger" /></>, valeur: <Score valeur={rapport.scoreDanger} />, note: "menace de l'équipe" },
        { label: <>Chaos <InfoScore id="chaos" /></>, valeur: <Score valeur={rapport.scoreChaos} />, note: "instabilité du onze" },
        { label: <>Fatigue <InfoScore id="fatigue" /></>,
          valeur: <Score valeur={rapport.fatigueMoy} couleur={niveauFatigueEquipe ? COULEUR_NIVEAU[niveauFatigueEquipe] : undefined}
            absent="Mesure du moment : disponible sur la saison en cours, avec des séances ou des matchs récents." />,
          note: niveauFatigueEquipe ? `${LIBELLE_NIVEAU[niveauFatigueEquipe]}, titulaires types` : "titulaires types" },
        { label: "Dynamique", valeur: <Score valeur={t.forme.score} absent="Il faut au moins 6 matchs pour juger une dynamique." />, note: jugeable ? t.forme.libelle : "trop tôt" },
      ]} />

      {rapport.matchsAnalyses === 0 && (
        <section className="panel p-8 text-center space-y-2">
          <div className="font-display text-lg font-bold text-ink">Pas encore de match analysé</div>
          <p className="text-sm text-muted max-w-xl mx-auto">
            Aucune feuille de match n'a été importée pour {rapport.clubNom}
            {saison ? <> sur la saison <strong className="text-ink">{saison.nom}</strong></> : null}.
            Le rapport se construit tout seul des les premières feuilles FMI.
          </p>
          <Link href="/import" className="btn btn-primary inline-flex">Importer une FMI</Link>
        </section>
      )}

      {rapport.matchsAnalyses > 0 && <>
      <nav aria-label="Sections du rapport" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-line pb-3">
        {ancres.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="py-1.5 text-sm text-muted hover:text-ink sm:py-0">{label}</a>
        ))}
      </nav>

      {!jugeable && (
        <section className="panel flex items-start gap-3 p-5">
          <Info size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <div>
            <div className="text-sm font-semibold text-ink">Pas encore assez de matchs pour dégager des tendances</div>
            <p className="mt-0.5 text-xs text-muted">
              {t.matchs} match{t.matchs > 1 ? "s" : ""} analyse{t.matchs > 1 ? "s" : ""} : il en faut au moins 6 pour comparer la forme récente au reste de la saison.
              Les mesures ci-dessous restent valables, mais sans courbe ni verdict de dynamique.
            </p>
          </div>
        </section>
      )}

      {/* Ce qu'il faut retenir */}
      {t.insights.length > 0 && (
        <Section id="constats" titre="Ce qu'il faut retenir"
          aide="constats détectés automatiquement sur les résultats de la saison">
          <InsightsGrid insights={t.insights} />
        </Section>
      )}

      {/* Dynamique : points par match, glissant */}
      {courbeOk && (
        <Section id="forme" titre="Dynamique"
          aide={`points par match, moyenne glissante sur ${t.forme.fenetre} matchs`}>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <CourbeGlissante points={t.courbe} noms={noms} unite="points par match" yMax={3}
                series={[{ label: "Points / match", valeurs: t.courbe.map((p) => p.ppmGlissant), variable: "--chart-1" }]}
                reference={{ label: "Moyenne saison", valeur: t.forme.saison.ppm }} />
            </div>
            <div className="space-y-5 xl:col-span-5">
              <ComparatifForme forme={t.forme} />
              {t.series.enCours.length > 0 && (
                <div>
                  <div className="mb-1 text-sm text-muted">Séries en cours</div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1">
                    {t.series.enCours.map((s) => (
                      <span key={s.type} className={`text-sm font-medium ${serieFavorable(s.type) ? "text-win" : "text-loss"}`}>{libelleSerie(s.type, s.longueur)}</span>
                    ))}
                  </div>
                </div>
              )}
              {recordsNotables.length > 0 && (
                <p className="text-[11px] leading-relaxed text-faint">
                  Records de la saison : {recordsNotables.map((r) => libelleSerie(r.type, r.longueur)).join(" · ")}.
                </p>
              )}
            </div>
          </div>
        </Section>
      )}

      {/* Attaque et defense */}
      {courbeOk && (
        <Section id="buts" titre="Attaque et défense"
          aide={`buts par match, moyenne glissante sur ${t.forme.fenetre} matchs`}>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <CourbeGlissante points={t.courbe} noms={noms} unite="buts par match" yMax={yButs}
                series={[
                  { label: "Marqués", valeurs: t.courbe.map((p) => p.bpGlissant), variable: "--chart-1" },
                  { label: "Encaissés", valeurs: t.courbe.map((p) => p.bcGlissant), variable: "--chart-2" },
                ]} />
            </div>
            <div className="xl:col-span-5">
              <ProfilCard profil={t.profil} moities={t.moities} />
            </div>
          </div>
        </Section>
      )}

      {/* Contexte : lieu et niveau des adversaires */}
      <section id="contexte" className="grid scroll-mt-24 grid-cols-12 gap-4">
        <div className={`panel col-span-12 p-5 ${t.parNiveau ? "lg:col-span-6" : ""}`}>
          <h2 className="titre-bloc mb-4 flex items-center gap-2">Domicile et extérieur</h2>
          <LieuxCard lieux={t.lieux} />
        </div>
        {t.parNiveau && (
          <div className="panel col-span-12 p-5 lg:col-span-6">
            <h2 className="titre-bloc mb-4 flex items-center gap-2">Selon le niveau de l'adversaire</h2>
            <NiveauCard niveaux={t.parNiveau} />
          </div>
        )}
      </section>

      {/* Moments du match et discipline : le graphique des buts n'a de sens que si les feuilles donnent la minute */}
      <section id="discipline" className="grid scroll-mt-24 grid-cols-12 gap-4">
        {t.butsParTranche.disponible && (
          <div className="panel col-span-12 p-5 lg:col-span-6">
            <h2 className="titre-bloc mb-4 flex items-center gap-2">Buts par tranche de 15 minutes</h2>
            <MomentsButs buts={t.butsParTranche} />
          </div>
        )}
        <div className={`panel col-span-12 p-5 ${t.butsParTranche.disponible ? "lg:col-span-6" : ""}`}>
          <h2 className="titre-bloc mb-4 flex items-center gap-2">Discipline</h2>
          <DisciplineCard discipline={t.discipline} matchs={t.matchs} large={!t.butsParTranche.disponible} />
          {!t.butsParTranche.disponible && (
            <p className="mt-4 border-t border-line pt-3 text-[11px] text-faint">
              Buts par tranche de 15 minutes : indisponible, {t.butsParTranche.couverture > 0
                ? <>les feuilles de match ne donnent la minute que de {Math.round(t.butsParTranche.couverture * 100)} % des buts.</>
                : <>les feuilles de match ne donnent pas la minute des buts.</>}{" "}
              Le graphique apparaîtra des que les buteurs seront renseignés.
            </p>
          )}
        </div>
      </section>

      {/* Le jeu saisi en direct, rapproche des mesures du rapport : reserve au staff du club (donnees privees). */}
      {maEquipe?.clubId === idClub && <JeuEquipeSection clubId={idClub} equipeId={equipe?.id} saisonId={saison?.id} />}

      {/* Faiblesses */}
      {rapport.faiblesses.length > 0 && (
        <section id="points" className="panel scroll-mt-24 p-5">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Points d'attention ({rapport.faiblesses.length})
          </h2>
          <ul className="divide-y divide-line">
            {rapport.faiblesses.map((f: any, i: number) => (
              <li key={i} className="grid gap-x-5 gap-y-1 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[92px_minmax(0,1fr)]">
                <span className={`text-sm font-medium leading-6 first-letter:uppercase ${f.niveau === "critique" ? "text-danger" : f.niveau === "alerte" ? "text-amber" : "text-muted"}`}>{f.niveau}</span>
                <div>
                  <div className="font-display text-lg font-semibold leading-6 text-ink">{f.titre}</div>
                  <div className="mt-0.5 text-sm text-muted">{f.detail}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="effectif" className="grid scroll-mt-24 grid-cols-12 gap-4">
        {/* Joueurs cles */}
        <div className="col-span-12 lg:col-span-7 panel p-5">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Joueurs clés
            <InfoScore id="impact" />
            <span className="text-[10px] text-faint normal-case font-normal tracking-normal ml-1">
              (titulaires réguliers à fort impact positif)
            </span>
          </h2>
          {rapport.joueursCles.length === 0 ? (
            <p className="text-sm text-muted py-4 text-center">
              Pas assez de données pour identifier des joueurs clés
              (au moins la moitié des matchs joués avec un impact positif).
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              {rapport.joueursCles.map((j: any) => (
                <div key={j.joueurId} className="flex items-start gap-3 border-t border-line py-3">
                  <div className="w-9 shrink-0 text-center font-display text-2xl font-bold leading-6 tabular-nums text-ink" title={`${j.matchsAvec} matchs avec lui`}>{j.matchsAvec}</div>
                  <div className="flex-1 min-w-0">
                    <Link href={`/joueur/${j.joueurId}`} className="font-display font-bold text-ink hover:text-accent truncate block">
                      {j.prenom} {j.nom}
                    </Link>
                    <div className="text-[11px] text-muted">{j.poste} · {j.titularisations} titu sur {rapport.matchsAnalyses}</div>
                    <div className="text-[11px] text-accent mt-0.5">
                      +{j.delta.toFixed(2)} pts/match · impact {j.impactPondere > 0 ? "+" : ""}{j.impactPondere}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rotation et stabilite par ligne */}
        <div className="col-span-12 lg:col-span-5 panel p-5">
          <h2 className="titre-bloc mb-4 flex items-center gap-2">
            Rotation du onze
          </h2>
          <RotationCard rotation={t.rotation} stabilite={stabilite} />
        </div>
      </section>


      {/* Maillons faibles — joueurs reguliers a impact negatif */}
      {rapport.impactsFaibles && rapport.impactsFaibles.length > 0 && (
        <section className="panel p-5">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Joueurs associés à moins de points
            <InfoScore id="impact" />
            <span className="text-[10px] text-faint normal-case font-normal tracking-normal ml-1">
              (titulaires réguliers, quand l'équipe marque moins de points avec eux)
            </span>
          </h2>
          <p className="text-[11px] text-faint mb-3">
            Ces joueurs ont joué au moins la moitié des matchs, et l'équipe obtient en moyenne moins de points quand ils sont sur
            le terrain. C&apos;est une corrélation sur peu de matchs, pas un jugement sur le joueur : adversaires, blessures et hasard
            pèsent aussi. Un point de départ pour en parler avec lui, pas une conclusion.
          </p>
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
            {rapport.impactsFaibles.map((j: any) => (
              <div key={j.joueurId} className="flex items-start gap-3 border-t border-line py-3">
                <div className="w-9 shrink-0 text-center font-display text-2xl font-bold leading-6 tabular-nums text-ink" title={`${j.matchsAvec} matchs avec lui`}>{j.matchsAvec}</div>
                <div className="flex-1 min-w-0">
                  <Link href={`/joueur/${j.joueurId}`} className="font-display font-bold text-ink hover:text-accent truncate block">
                    {j.prenom} {j.nom}
                  </Link>
                  <div className="text-[11px] text-muted">
                    {j.poste} · {j.titularisations} titu sur {rapport.matchsAnalyses}
                  </div>
                  <div className="text-[11px] text-danger mt-0.5">
                    {j.delta.toFixed(2)} pts/match · impact {j.impactPondere}
                  </div>
                  <div className="text-[10px] text-faint">
                    Avec : {j.pointsParMatchAvec.toFixed(2)} ppm · Sans : {j.pointsParMatchSans.toFixed(2)} ppm
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid grid-cols-12 gap-4">
        {/* Compo probable */}
        <div className="col-span-12 lg:col-span-7 panel p-5">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Compo probable ({rapport.compoProbable.length}/11)
          </h2>
          <AideDecision className="-mt-1.5 mb-3" />
          {rapport.compoProbableSource === "modele" ? (
            <p className="-mt-1.5 mb-3 text-[11px] text-faint">
              Prédite par le modèle de l'IA ({rapport.compoProbableModele ?? "modèle actif"}), d'après les {rapport.compoProbableSur} dernières feuilles :
              la colonne Chance est sa probabilité que le joueur commence le prochain match.
            </p>
          ) : rapport.numeros?.fiabilite?.exploitable && (
            <p className="-mt-1.5 mb-3 text-[11px] text-faint">
              Un joueur par numéro de maillot (1 gardien, 2 DD, 3 DG, 4 DCD, 5 DCG, 6 MDC, 7 AG, 8 MC, 9 BU, 10 MO, 11 AD), sur les {rapport.numeros.matchs} dernières feuilles.
            </p>
          )}
          {(rapport.suspendus?.length ?? 0) > 0 && (
            <p className="mb-3 text-[11px] text-amber" data-testid="suspendus">
              Suspendu{rapport.suspendus.length > 1 ? "s" : ""} (rouge au dernier match), absent{rapport.suspendus.length > 1 ? "s" : ""} de cette compo : {rapport.suspendus.join(", ")}.
            </p>
          )}
          {rapport.compoProbable.length === 0 ? (
            <p className="text-sm text-muted py-4 text-center">
              Aucun joueur récurrent — trop peu de matchs pour déduire une compo.
            </p>
          ) : (
            <table className="table-fm">
              <thead>
                <tr>
                  <th>#</th><th>Joueur</th><th>Poste</th>
                  {rapport.compoProbableSource === "modele" && <th className="text-right">Chance</th>}
                  <th className="text-right"><span className="max-sm:hidden">Titularisations</span><span className="sm:hidden">Titu.</span></th>
                </tr>
              </thead>
              <tbody>
                {[...rapport.compoProbable]
                  .sort((a: any, b: any) => (a.numero ?? 99) - (b.numero ?? 99))
                  .map((c: any, i: number) => (
                  <tr key={i}>
                    <td className="font-mono text-muted">{c.numero ?? "—"}</td>
                    <td className="font-semibold">{c.nom}</td>
                    <td><span className="badge">{c.poste}</span></td>
                    {rapport.compoProbableSource === "modele" && <td className="text-right font-semibold tabular-nums">{typeof c.proba === "number" ? `${Math.round(c.proba * 100)} %` : "—"}</td>}
                    <td className="text-right tabular-nums">
                      {c.matchsJoues}
                      <span className="text-faint text-[10px]">
                        /{rapport.compoProbableSur ?? rapport.matchsAnalyses}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rapport.numeros && (rapport.numeros.indices.length > 0 || rapport.numeros.notes.length > 0) && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="stat-label mb-1.5">Ce que disent les numéros</div>
              <ul className="space-y-1 text-xs leading-relaxed text-muted">
                {rapport.numeros.indices.slice(0, 4).map((i: any) => <li key={i.texte}>{i.texte}</li>)}
                {rapport.numeros.notes.map((n: string) => <li key={n} className="text-faint">{n}</li>)}
              </ul>
            </div>
          )}
        </div>

        {/* Minute moyenne changements */}
        <div className="col-span-12 lg:col-span-5 panel p-5">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Timing des changements
          </h2>
          {rapport.changementsMoy.moyenne === 0 ? (
            <p className="text-sm text-muted py-4 text-center">
              Aucun changement enregistré.
            </p>
          ) : (
            <>
              <div className="grid place-items-center mb-4">
                <DonutStat value={rapport.changementsMoy.moyenne} size={120} stroke={10}
                  color="rgb(var(--amber))" label="min moy." max={90}/>
              </div>
              <ul className="space-y-1.5 text-sm">
                {rapport.changementsMoy.parTypeMatch.map((t: any) => (
                  <li key={t.type} className="flex items-center justify-between text-xs">
                    <span className="text-muted capitalize">{t.type}</span>
                    <span className="tabular-nums">
                      {t.nbChangements > 0 ? `${t.moyenne}'` : "—"}
                      <span className="text-faint ml-1">({t.nbChangements})</span>
                    </span>
                  </li>
                ))}
              </ul>
              {rapport.changementsMoy.nbChangementsAvant60 > 0 && (
                <p className="text-[11px] text-amber mt-3 italic">
                  {rapport.changementsMoy.nbChangementsAvant60} changement(s)
                  effectué(s) avant la 60e minute — peut indiquer un onze
                  initial mal calibre.
                </p>
              )}
            </>
          )}
        </div>
      </section>

      {/* Changements de coach detectes — alerte visible en haut */}
      {rapport.changementsCoach && rapport.changementsCoach.length > 0 && (
        <section className="panel p-5 border-l-2 border-amber">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Changement{rapport.changementsCoach.length > 1 ? "s" : ""} d'entraîneur détecté{rapport.changementsCoach.length > 1 ? "s" : ""}
            
          </h2>
          <ul className="divide-y divide-line">
            {rapport.changementsCoach.map((c: any, i: number) => (
              <li key={i} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="w-32 text-[13px] tabular-nums text-muted">
                  {dateCourteFr(c.date)}{c.journee ? ` · ${libelleJournee(c.journee)}` : ""}
                </span>
                <span className="text-muted">{c.avant}</span>
                <ArrowRight size={12} className="text-amber"/>
                <span className="text-ink font-semibold">{c.apres}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-faint mt-3 italic">
            Détecté automatiquement depuis l'enchaînement des feuilles FMI :
            un changement d'entraîneur (fonction E) entre deux journées
            successives indique une bascule de staff.
          </p>
        </section>
      )}

      {/* Tableau des coachs */}
      {rapport.coachs && rapport.coachs.length > 0 && (
        <section id="staff" className="panel scroll-mt-24 p-5">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Staff identifié ({rapport.coachs.length})
          </h2>
          <p className="text-[11px] text-faint mb-3">
            Liste des entraîneurs, adjoints, médecins et dirigeants ayant
            accompagne l'équipe sur les FMI analysées. Les délégués de
            rencontre (DR) sont exclus des cumuls. Le taux de réussite est
            calculé uniquement sur les matchs où le staff était présent.
          </p>
          <table className="table-fm">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Fonction</th>
                <th className="text-center">Matchs</th>
                <th className="text-center max-sm:hidden"><Abr k="V-N-D" /></th>
                <th className="text-right"><Abr k="% V" /></th>
                <th className="max-sm:hidden">Cartons</th>
                <th className="max-sm:hidden">Période</th>
              </tr>
            </thead>
            <tbody>
              {rapport.coachs.map((c: any) => (
                <tr key={c.coachId}>
                  <td className="font-semibold">
                    <Link href={`/coachs/${c.coachId}`} className="hover:text-accent hover:underline">
                      <span className="text-faint">{c.prenom} </span>{c.nom}
                    </Link>
                  </td>
                  <td>
                    {c.fonctionPrincipale ? (
                      <span className={`badge text-[10px] ${
                        c.fonctionPrincipale === "Entraineur" ? "badge-accent"
                        : c.fonctionPrincipale === "Adjoint" ? "badge-sky"
                        : c.fonctionPrincipale === "Medecin" ? "badge-amber"
                        : ""
                      }`}>{c.fonctionPrincipale}</span>
                    ) : <span className="text-faint">—</span>}
                    <span className="text-[10px] text-faint ml-2 max-sm:hidden">{c.fonctions}</span>
                  </td>
                  <td className="text-center tabular-nums">{c.matchsPresent}</td>
                  <td className="text-center text-[11px] tabular-nums max-sm:hidden">
                    <span className="text-win">{c.v}</span>-
                    <span className="text-draw">{c.n}</span>-
                    <span className="text-loss">{c.d}</span>
                  </td>
                  <td className={`text-right font-display font-bold tabular-nums ${
                    c.txReussite >= 60 ? "text-accent"
                    : c.txReussite >= 30 ? "text-amber" : "text-danger"
                  }`}>{c.txReussite}%</td>
                  <td className="max-sm:hidden"><Cartons jaunes={c.cartonsJaunes} rouges={c.cartonsRouges} /></td>
                  <td className="text-[10px] text-faint max-sm:hidden">
                    {c.premierMatch && c.dernierMatch ? (
                      c.premierMatch === c.dernierMatch ? dateCourteFr(c.premierMatch)
                      : `${dateCourteFr(c.premierMatch)} → ${dateCourteFr(c.dernierMatch)}`
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <LegendeColonnes abreviations={["V-N-D", "% V"]} />
        </section>
      )}

      {/* Partnerships */}
      {rapport.partnerships.length > 0 && (
        <section className="panel p-5">
          <h2 className="titre-bloc mb-3 flex items-center gap-2">
            Combinaisons de joueurs gagnantes
          </h2>
          <p className="text-[11px] text-faint mb-3">
            Trios de défense, milieu et duos d'attaque alignés plusieurs
            fois ensemble, avec leur taux de victoire.
          </p>
          <table className="table-fm">
            <thead>
              <tr>
                <th>Ligne</th><th>Joueurs</th>
                <th className="text-center max-sm:hidden">Matchs</th>
                <th className="text-center">V-N-D</th>
                <th className="text-center max-sm:hidden">BP/BC</th>
                <th className="text-right">% V</th>
              </tr>
            </thead>
            <tbody>
              {rapport.partnerships.map((p: any, i: number) => (
                <tr key={i}>
                  <td>
                    <span className={`badge text-[10px] ${
                      p.type === "attaque" ? "badge-danger"
                      : p.type === "defense" ? "badge-accent"
                      : "badge-amber"
                    }`}>{p.type}</span>
                  </td>
                  <td className="text-xs font-semibold">{p.joueurs.join(" + ")}</td>
                  <td className="text-center tabular-nums max-sm:hidden">{p.matchsEnsemble}</td>
                  <td className="text-center text-[11px] tabular-nums">
                    <span className="text-win">{p.v}</span>-
                    <span className="text-draw">{p.n}</span>-
                    <span className="text-loss">{p.d}</span>
                  </td>
                  <td className="text-center font-mono text-xs max-sm:hidden">{p.bp}-{p.bc}</td>
                  <td className={`text-right font-display font-bold tabular-nums ${
                    p.txReussite >= 60 ? "text-accent"
                    : p.txReussite >= 30 ? "text-amber" : "text-danger"
                  }`}>{p.txReussite}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Tableau impact tous joueurs */}
      <section id="joueurs" className="panel scroll-mt-24 p-5">
        <h2 className="titre-bloc mb-3 flex items-center gap-2">
          Impact de chaque joueur sur les résultats
        </h2>
        <p className="text-[11px] text-faint mb-3">
          Comparaison des points par match selon la présence (titulaire ou
          remplaçant rentre en jeu) ou l'absence du joueur. L'<strong>impact
          pondéré</strong> tient compte du nombre de matchs joués : un joueur
          n'ayant joué qu'un match victorieux ne ressort pas artificiellement
          au top. La liste est triée par cet indicateur.
        </p>
        <table className="table-fm">
          <thead>
            <tr>
              <th>Joueur</th>
              <th className="max-sm:hidden">Poste</th>
              <th className="text-center max-sm:hidden">Matchs avec</th>
              <th className="text-center max-sm:hidden">Sans</th>
              <th className="text-right max-sm:hidden">PPM avec</th>
              <th className="text-right max-sm:hidden">PPM sans</th>
              <th className="text-right">Delta</th>
              <th className="text-right">Impact pondéré</th>
            </tr>
          </thead>
          <tbody>
            {rapport.impacts.slice(0, 20).map((i: any) => (
              <tr key={i.joueurId}>
                <td>
                  <Link href={`/joueur/${i.joueurId}`} className="font-semibold hover:text-accent">
                    <span className="text-faint">{i.prenom}</span> {i.nom}
                  </Link>
                </td>
                <td className="max-sm:hidden"><span className="badge text-[10px]">{i.poste ?? "—"}</span></td>
                <td className="text-center tabular-nums max-sm:hidden">{i.matchsAvec}</td>
                <td className="text-center tabular-nums text-faint max-sm:hidden">{i.matchsSans}</td>
                <td className="text-right tabular-nums max-sm:hidden">{i.pointsParMatchAvec.toFixed(2)}</td>
                <td className="text-right tabular-nums text-faint max-sm:hidden">{i.pointsParMatchSans.toFixed(2)}</td>
                <td className={`text-right tabular-nums font-display font-bold ${
                  i.delta > 0.5 ? "text-accent"
                  : i.delta < -0.5 ? "text-danger" : ""
                }`}>
                  {i.delta > 0 && <ArrowRight size={10} className="inline -rotate-45 text-accent mr-0.5"/>}
                  {i.delta < 0 && <ArrowRight size={10} className="inline rotate-45 text-danger mr-0.5"/>}
                  {i.delta >= 0 ? "+" : ""}{i.delta.toFixed(2)}
                </td>
                <td className={`text-right tabular-nums font-display font-bold ${
                  i.impactPondere > 0.5 ? "text-accent"
                  : i.impactPondere < -0.5 ? "text-danger" : "text-faint"
                }`}>
                  {i.impactPondere >= 0 ? "+" : ""}{i.impactPondere.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rapport.impacts.length > 20 && (
          <p className="text-[11px] text-faint mt-3 text-center">
            Affichage des 20 premiers — {rapport.impacts.length} joueurs analyses au total.
          </p>
        )}
      </section>
      </>}
    </div>
  );
}

function Section({
  id, titre, aide, children,
}: { id: string; titre: string; aide?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="panel scroll-mt-24 p-5">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="titre-bloc">{titre}</h2>
        {aide && <span className="text-sm text-muted">{aide}</span>}
      </div>
      {children}
    </section>
  );
}

/** Un score sur 100, ou un tiret qui dit pourquoi il manque. */
function Score({ valeur, couleur, absent }: { valeur: number | null; couleur?: string; absent?: string }) {
  if (valeur === null) return <span className="text-faint" role="img" aria-label={absent ?? "Non disponible"} title={absent}>–</span>;
  return <span style={couleur ? { color: couleur } : undefined}>{Math.round(valeur)}<span className="ml-1 text-base font-normal text-muted">/ 100</span></span>;
}
