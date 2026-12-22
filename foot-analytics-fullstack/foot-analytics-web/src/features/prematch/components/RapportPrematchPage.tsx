// src/features/prematch/components/RapportPrematchPage.tsx
//
// Rapport PRE-MATCH en un clic : mon equipe contre le club `clubId`, sur la saison choisie.
// Une seule page, lisible en deux minutes avant le match et imprimable (bouton "Imprimer / PDF") :
// pistes pour le match, comparatif, face-a-face, ce qu'il faut savoir de l'adversaire, arbitre.
// Les donnees viennent de GET /analyse/prematch ; rien n'est invente, chaque piste cite son chiffre.

import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Info } from "lucide-react";

import { api } from "@/shared/lib/api";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";
import { decimal } from "@/features/analyse/lib/tendances-format";
import { COULEUR_NIVEAU, LIBELLE_NIVEAU, niveauFatigue, plusFatigues } from "@/features/joueurs/lib/fatigue";
import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { InsightsGrid } from "@/features/analyse/components/InsightsGrid";
import { OngletsDossier } from "@/features/rapports/components/OngletsDossier";
import { Cartons, NbCartons } from "@/shared/ui/FaitsMatch";
import { dateCourteFr } from "@/features/matchs/lib/matchs-equipe";
import { encreSur, identiteClub } from "@/features/clubs/lib/club-identite";
import { Pitch } from "@/shared/ui/Pitch";
import { InfoScore } from "@/features/transparence/components/InfoScore";
import { LegendeScores } from "@/features/transparence/components/LegendeScores";
import { AideDecision } from "@/features/legal/components/AideDecision";

import { joueursSurTerrain, libellesPostes } from "../lib/onze-terrain";
import { ExportRapport } from "./ExportRapport";
import { ObservationsContreEux } from "./ObservationsContreEux";
import { PistesMatch } from "./PistesMatch";
import { ComparatifEquipes } from "./ComparatifEquipes";
import { JoueursAMenager } from "./JoueursAMenager";
import { ProjectionResultat } from "./ProjectionResultat";
import { JeuAdversaire } from "@/features/analyse-jeu/components/JeuAdversaire";
import { SystemeProbable } from "./SystemeProbable";
import { LienRetour } from "@/features/shell/components/LienRetour";

export default async function RapportPrematch({
  params, searchParams,
}: { params: Promise<{ clubId: string }>; searchParams: Promise<{ matchId?: string }> }) {
  const { clubId: adversaireClubId } = await params;
  const { matchId: matchDemande } = await searchParams;
  const [equipes, saisons, matchs] = await Promise.all([api.equipes(), api.saisons(), api.matchs()]);
  const { equipe: maEquipe, saison } = await resolveEquipePropre({ equipes, saisons, matchs });

  if (!maEquipe) {
    return (
      <Vide titre="Choisissez d'abord votre équipe">
        Le rapport pré-match se lit du point de vue de votre équipe. Sélectionnez-la dans la barre du haut, puis revenez ici.
      </Vide>
    );
  }
  if (maEquipe.clubId === adversaireClubId) {
    return <Vide titre="C'est votre propre club">Choisissez un club adverse pour préparer le match.</Vide>;
  }

  // Notre effectif : la fatigue n'est mesuree que sur la saison en cours.
  const [r, pagesExport, effectif, clubs] = await Promise.all([
    api.prematch(maEquipe.id, adversaireClubId, matchDemande ?? null), api.pagesPrematch(),
    saison?.actif ? api.effectifEquipe(maEquipe.id) : Promise.resolve([] as any[]),
    api.clubs(),
  ]);
  if (!r) notFound();
  const aMenager = plusFatigues(effectif.filter((j: any) => j.id), 5);

  const { monEquipe: moi, adversaire: adv, analyse: a, arbitre, match, faceAFace: face } = r;
  const champ = [r.championnat.competition, r.championnat.poule ? `poule ${r.championnat.poule}` : null,
    r.championnat.saisonNom ? `saison ${r.championnat.saisonNom}` : null].filter(Boolean).join(", ");
  const fatigue = niveauFatigue(a?.fatigueMoy ?? null);
  const faiblesses = a?.faiblesses ?? [];
  const clubAdv = clubs.find((c: any) => c.id === adv.clubId);
  const couleurAdv = clubAdv ? identiteClub(clubAdv).couleurPerso : null;
  const genere = new Date(r.genereLe).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });

  return (
    <div className="space-y-5 fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <LienRetour repli="/rapports" libelle="aux rapports" />
        <OngletsDossier clubId={adversaireClubId} courant="prematch" prematchOuvert matchId={match?.id ?? null} />
        <div className="flex items-center gap-2">
          <ExportRapport equipeId={maEquipe.id} adversaireId={adversaireClubId} matchId={match?.id ?? null} pages={pagesExport} />
        </div>
      </div>

      {/* En-tete : l'affiche du match */}
      <header className="panel p-5 sm:px-6">
        <h1 className="sr-only">Rapport pré-match : {moi.clubNom} contre {adv.clubNom}</h1>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
          <div className="flex min-w-0 items-center gap-4 max-sm:flex-col max-sm:gap-2 max-sm:text-center">
            <ClubBadge clubId={moi.clubId} size={48} />
            <div className="min-w-0 max-w-full">
              <div className="font-display text-base font-bold leading-tight text-ink break-words sm:text-2xl">{moi.clubNom}</div>
              <div className="mt-0.5 text-[13px] text-muted">{moi.rang !== null ? `${ordinal(moi.rang)}, ${moi.pts} points` : moi.equipeNom}</div>
            </div>
          </div>
          <div className="text-center font-display text-lg font-semibold leading-6 text-ink">
            {match?.date ? <>{dateCourteFr(match.date)}{match.heure && <span className="block tabular-nums">{match.heure}</span>}</> : <span className="text-base text-muted">contre</span>}
          </div>
          <div className="flex min-w-0 items-center justify-end gap-4 text-right max-sm:flex-col-reverse max-sm:gap-2 max-sm:text-center">
            <div className="min-w-0 max-w-full">
              <div className="font-display text-base font-bold leading-tight text-ink break-words sm:text-2xl">{adv.clubNom}</div>
              <div className="mt-0.5 text-[13px] text-muted">{adv.rang !== null ? `${ordinal(adv.rang)}, ${adv.pts} points` : "Hors classement"}</div>
            </div>
            <ClubBadge clubId={adv.clubId} size={48} />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-4 text-sm text-muted">
          <span>{moi.equipeNom}</span>
          {champ && <span>{champ}</span>}
          {match ? (
            <>
              {match.journee && <span>Journée {match.journee.replace(/\D/g, "") || match.journee}</span>}
              <span>{match.domicile ? "À domicile" : "À l'extérieur"}</span>
              {match.terrain && <span>{match.terrain}</span>}
            </>
          ) : (
            <span className="text-amber">Aucun match programmé : rapport de préparation général</span>
          )}
        </div>
      </header>

      {/* Comparatif et pistes, cote a cote */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Section titre="Les deux équipes" aide="la meilleure valeur de chaque ligne est en couleur">
          <ComparatifEquipes moi={moi} adv={adv} domicileMoi={match ? match.domicile : null} />
          {(moi.matchs === 0 || adv.matchs === 0) && (
            <p className="mt-3 text-[13px] text-faint">
              {moi.matchs === 0 ? moi.clubNom : adv.clubNom} n'a pas encore de match joué sur cette saison : ses chiffres restent vides.
            </p>
          )}
        </Section>
        <Section titre="Pistes pour le match" aide="les plus importantes d'abord">
          {r.pistes.length > 0 ? <PistesMatch pistes={r.pistes} /> : (
            <Note>
              Pas encore assez de matchs joués pour dégager des pistes fiables. Le comparatif reste valable.
            </Note>
          )}
        </Section>
      </div>

      {/* Projection du resultat, et nos joueurs a menager */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Section titre="Projection du résultat"
          aide={r.projection?.source === "ia" ? "score prédit par l'IA, appris sur les résultats passés" : "modèle de Poisson sur les moyennes de buts des deux équipes"}>
          <ProjectionResultat r={r} />
          <LegendeScores ids={["projection"]} className="mt-3" />
          <AideDecision className="mt-3" />
        </Section>
        <Section titre="Chez nous : charge la plus élevée"
          aide="les plus chargés de l'effectif sur les 28 derniers jours : une estimation, c'est le staff qui décide du repos">
          <JoueursAMenager joueurs={aMenager as any} saisonActive={!!saison?.actif} />
        </Section>
      </div>

      {/* Face-a-face */}
      <Section titre="Face-a-face"
        aide={`${moi.equipeNom} contre ${adv.clubNom}, toutes saisons`}>
        {face.rencontres.length === 0 ? <Note>Aucune rencontre passée enregistrée entre ces deux clubs.</Note> : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            <div className="md:col-span-4">
              <div className="flex items-end gap-3">
                <div className="font-display text-4xl font-bold tabular-nums text-ink">{face.bilan.v}<span className="text-faint">-</span>{face.bilan.n}<span className="text-faint">-</span>{face.bilan.d}</div>
                <div className="pb-1 text-xs text-muted">V-N-D sur {face.bilan.joues} match{face.bilan.joues > 1 ? "s" : ""}</div>
              </div>
              <div className="mt-1 text-xs text-muted">Buts : {face.bilan.bp} marqués, {face.bilan.bc} encaissés</div>
            </div>
            <ul className="divide-y divide-line md:col-span-8">
              {face.rencontres.slice(0, 5).map((x) => (
                <li key={x.matchId} className="no-coupure flex items-center gap-3 py-2 text-sm first:pt-0">
                  <span className={`pill-${x.issue.toLowerCase() as "v" | "n" | "d"}`}>{x.issue}</span>
                  <span className="tabular-nums font-semibold text-ink">{x.bp}-{x.bc}</span>
                  <span className="text-xs text-muted">{x.domicile ? "À domicile" : "À l'extérieur"}</span>
                  <span className="ml-auto text-xs text-faint">{dateCourteFr(x.date)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      {/* Son jeu d'apres NOS matchs contre lui (saisis en direct) */}
      <Section titre={`Son jeu contre nous`}
        aide="tirs, zones et buts d'après les matchs que nous avons saisis en direct">
        <JeuAdversaire equipeId={maEquipe.id} adversaireId={adversaireClubId} nom={adv.clubNom} />
      </Section>

      {/* Ce que NOTRE staff a observe de lui apres nos matchs contre lui (apres-match) */}
      <Section titre="Ce qu'on a observé"
        aide="nos observations après les matchs joués contre lui : dispositif, points forts, pressing, coups de pied arrêtés…">
        <ObservationsContreEux synthese={r.observations ?? { matchs: 0, derniere: null, sections: [] }} nom={adv.clubNom} />
      </Section>

      {/* Systeme de jeu probable : dispositifs renseignes et numeros de maillot */}
      <Section titre="Système de jeu probable"
        aide="dispositifs renseignés sur ses matchs et changements de numéro de maillot : la feuille de match ne donne pas le dispositif">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className={r.systemeAdverse.probable && r.numeros?.onze.length ? "md:col-span-7" : "md:col-span-12"}>
            <SystemeProbable donnees={r.systemeAdverse} numeros={r.numeros} adversaire={adv.clubNom} />
            <AideDecision className="mt-3" />
          </div>
          {r.systemeAdverse.probable && r.numeros && r.numeros.onze.length > 0 && (
            <div className="mx-auto w-full max-w-[300px] md:col-span-5">
              <Pitch formation={r.systemeAdverse.probable.systeme} couleur={couleurAdv ?? "rgb(var(--sky))"} encre={couleurAdv ? encreSur(couleurAdv) : undefined} titre="Onze probable"
                joueurs={joueursSurTerrain(r.numeros.onze, r.systemeAdverse.probable.disposition)}
                libellesPostes={libellesPostes(r.numeros.onze, r.systemeAdverse.probable.disposition)} />
            </div>
          )}
        </div>
      </Section>

      {/* Adversaire */}
      {a ? (
        <>
          <Section titre={`Ce qu'il faut savoir sur ${adv.clubNom}`}
            aide={<>{a.matchsAnalyses} match{a.matchsAnalyses > 1 ? "s" : ""} analyse{a.matchsAnalyses > 1 ? "s" : ""}
              {a.entraineur && <> · entraîneur : {a.entraineurId
                ? <Link href={`/coachs/${a.entraineurId}`} className="text-accent underline underline-offset-2">{a.entraineur}</Link> : a.entraineur}</>}</>}>
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Chiffre label="Danger" valeur={decimal(a.scoreDanger, 0)} suffixe="/ 100" note="menace offensive" />
              <Chiffre label="Stabilité du onze" valeur={decimal(100 - a.scoreChaos, 0)} suffixe="/ 100" note={a.scoreChaos >= 50 ? "onze très changé" : "onze stable"} />
              <Chiffre label="Fatigue" valeur={a.fatigueMoy === null ? "–" : decimal(a.fatigueMoy, 0)} suffixe={a.fatigueMoy === null ? "" : "/ 100"}
                note={fatigue ? `${LIBELLE_NIVEAU[fatigue]} (titulaires)` : "non mesurable"} couleur={fatigue ? COULEUR_NIVEAU[fatigue] : undefined} />
              <Chiffre label="Changements" valeur={decimal(a.changementsMoyenne, 1)} suffixe="/ match" note="moyenne" />
            </div>
            {a.insights.length > 0 && <InsightsGrid insights={a.insights as any} />}
          </Section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Section titre={<>Onze probable <InfoScore id="compo-probable" /></>}
              aide={a.compoProbableSource === "modele"
                ? `prédit par l'IA (${a.compoProbableModele ?? "modèle actif"}) : la chance de chaque joueur de commencer`
                : r.numeros?.fiabilite.exploitable ? `un joueur par numéro de maillot, sur ses ${r.numeros.matchs} dernières feuilles` : "titulaires les plus utilisés, par poste"}>
              <AideDecision className="mb-3" />
              {(a.suspendus?.length ?? 0) > 0 && (
                <p className="mb-2 text-[11px] text-amber" data-testid="suspendus">
                  Suspendu{a.suspendus!.length > 1 ? "s" : ""} (rouge au dernier match), absent{a.suspendus!.length > 1 ? "s" : ""} de ce onze : {a.suspendus!.join(", ")}.
                </p>
              )}
              {a.compoProbable.length === 0 ? <Note>Composition non disponible.</Note> : (
                <ul className="divide-y divide-line">
                  {[...a.compoProbable].sort((x, y) => (x.numero ?? 99) - (y.numero ?? 99)).map((j) => (
                    <li key={`${j.poste}-${j.nom}`} className="flex items-center gap-3 py-1.5 text-sm">
                      <span className="w-6 text-right font-mono text-xs text-faint">{j.numero ?? ""}</span>
                      <span className="w-12 text-muted">{j.poste}</span>
                      <span className="min-w-0 flex-1 truncate font-medium text-ink">{j.nom}</span>
                      {typeof j.proba === "number" && <span className="text-xs font-semibold tabular-nums text-ink" title="Chance de commencer le match, d'après l'IA">{Math.round(j.proba * 100)} %</span>}
                      <span className="text-xs tabular-nums text-faint">{j.matchsJoues} titu.</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section titre="Joueurs à surveiller"
              aide="points par match avec eux, en plus">
              {a.joueursCles.length === 0 ? <Note>Pas assez de matchs pour isoler des joueurs clés.</Note> : (
                <ul className="divide-y divide-line">
                  {a.joueursCles.map((j) => (
                    <li key={`${j.joueurId ?? j.nom}`} className="flex items-center gap-3 py-2 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-ink">{[j.prenom, j.nom].filter(Boolean).join(" ")}</div>
                        <div className="text-[11px] text-muted">{j.poste ?? "—"} · {j.titularisations} titularisation{j.titularisations > 1 ? "s" : ""} · {j.matchsAvec} matchs</div>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-win">+{decimal(j.delta, 2)} pt/m.</span>
                    </li>
                  ))}
                </ul>
              )}
              {a.avertis.length > 0 && (
                <div className="mt-4 border-t border-line pt-3">
                  <div className="h-section mb-2 flex items-center gap-2"><AlertTriangle size={11} className="text-amber" /> Les plus sanctionnés <span className="font-normal normal-case tracking-normal text-faint">cartons de la saison</span></div>
                  <ul className="space-y-1">
                    {a.avertis.map((j) => (
                      <li key={j.nom} className="flex items-center gap-2 text-sm">
                        <span className="min-w-0 flex-1 truncate text-ink">{j.nom}</span>
                        <Cartons jaunes={j.jaunes} rouges={j.rouges} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>
          </div>

          {faiblesses.length > 0 && (
            <Section titre="Points faibles identifiés" aide="à cibler pendant le match">
              <ul className="divide-y divide-line">
                {faiblesses.map((f) => (
                  <li key={f.titre} className="no-coupure py-3 first:pt-0 last:pb-0">
                    <div className="font-display text-lg font-semibold leading-6 text-ink">{f.titre}</div>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">{f.detail}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </>
      ) : (
        <Section titre={`Ce qu'il faut savoir sur ${adv.clubNom}`}>
          <Note>
            Aucune feuille de match de {adv.clubNom} n'a été analysée sur cette saison : pas de composition probable ni de joueur clé.
            Importez ses feuilles FMI pour enrichir ce rapport.
          </Note>
        </Section>
      )}

      {/* Arbitre */}
      <Section titre="Arbitre"
        aide={match ? undefined : "disponible quand un match est programmé avec son arbitre"}>
        {arbitre ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Chiffre label="Arbitre" valeur={arbitre.nom} note={arbitre.profil ? `profil ${arbitre.profil.toLowerCase()}` : "profil non déterminé"} petit />
              <Chiffre label="Matchs au sifflet" valeur={String(arbitre.matchsPrincipal)} note="comme arbitre central" />
              <Chiffre label="Cartons / match" valeur={decimal(arbitre.cartonsParMatch, 1)} note={<span className="flex gap-3"><NbCartons couleur="jaune" n={arbitre.cartonsJaunes} zero /><NbCartons couleur="rouge" n={arbitre.cartonsRouges} zero /></span>} />
            </div>
            {arbitre.motifsTop && (
              <div className="mt-3">
                <div className="stat-label mb-1.5">Sanctions les plus données</div>
                <ul className="flex flex-wrap gap-1.5">
                  {arbitre.motifsTop.split(" · ").map((m) => <li key={m} className="badge">{m}</li>)}
                </ul>
              </div>
            )}
          </>
        ) : (
          <Note>{match?.id ? "Aucun arbitre désigné (ou inconnu de la base) pour ce match." : "Pas de match cible, donc pas d'arbitre."}</Note>
        )}
      </Section>

      <p className="flex items-center gap-1.5 px-1 text-[11px] text-faint">
        <Info size={11} aria-hidden /> Rapport généré le {genere} à partir des feuilles de match importées. Les chiffres sous le seuil d'échantillon ne donnent lieu à aucune piste.
      </p>
    </div>
  );
}

const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);

function Section({
  titre, aide, children,
}: { titre: React.ReactNode; aide?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="panel p-5">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink">{titre}</h2>
        {aide && <span className="text-[13px] text-muted">{aide}</span>}
      </div>
      {children}
    </section>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

function Chiffre({
  label, valeur, suffixe, note, couleur, petit,
}: { label: string; valeur: string; suffixe?: string; note: React.ReactNode; couleur?: string; petit?: boolean }) {
  return (
    <div className="no-coupure min-w-0 border-t border-line pt-2.5">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-1">
        <span className={`font-display font-bold tabular-nums ${petit ? "text-xl leading-snug" : "text-3xl"} text-ink`} style={couleur ? { color: couleur } : undefined}>{valeur}</span>
        {suffixe && <span className="stat-suffix">{suffixe}</span>}
      </div>
      <div className="mt-0.5 text-[13px] text-muted">{note}</div>
    </div>
  );
}

function Vide({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4 fade-up">
      <LienRetour repli="/rapports" libelle="aux rapports" />
      <section className="panel space-y-2 p-8 text-center">
        <div className="font-display text-lg font-bold text-ink">{titre}</div>
        <p className="mx-auto max-w-xl text-sm text-muted">{children}</p>
      </section>
    </div>
  );
}
