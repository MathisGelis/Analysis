// src/features/dashboard/components/DashboardPage.tsx
//
// Tableau de bord, dans l'ordre ou le staff se pose les questions :
//  - le prochain match, quoi preparer et les deux equipes face a face
//  - les chiffres de la saison, puis la course en tete match apres match
//  - le classement autour de mon equipe, le dernier match, les indisponibles
//  - les joueurs : fatigue, buteurs, indiscipline
//
// Tout est filtre par la saison choisie dans le selecteur.

import Link from "next/link";

import { api } from "@/shared/lib/api";
import { getOwnClubIdServer } from "@/features/equipes/lib/own-club";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";
import { RepriseAccueil } from "@/features/accueil/components/RepriseAccueil";
import { bilanDesResultats, dateCourteFr, dateLongueFr, parseDateMatch, prochainMatch, resultatsDeLEquipe } from "@/features/matchs/lib/matchs-equipe";
import {
  diffButs, fenetreClassement, ligneDeLEquipe, lignesDuChampionnat, matchsDuChampionnat,
} from "@/features/classement/lib/classement";
import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { courbeRival, joursAvant, libelleSerieIssue, pointsCumules, serieEnCours } from "@/features/dashboard/lib/course";
import { decimal } from "@/features/analyse/lib/tendances-format";
import { BandeChiffres } from "@/shared/ui/BandeChiffres";
import { FormeStrip } from "@/shared/ui/Charts";
import { Cartons, NbCartons } from "@/shared/ui/FaitsMatch";
import { lireDetailFatigue, plusFatigues } from "@/features/joueurs/lib/fatigue";
import { modeSaison } from "@/features/saisons/lib/saison-mode";
import { pageAccessible } from "@/features/shell/lib/acces-pages";
import type { Issue } from "@/shared/lib/types";

import { CourseEnTete, type MatchCourse } from "./CourseEnTete";

export default async function Dashboard() {
  const CLUB_PROPRE_ID = await getOwnClubIdServer();

  const [clubs, classement, matchs, equipes, saisons] = await Promise.all([
    api.clubs(),
    api.classement(),
    api.matchs(),
    api.equipes(),
    api.saisons(),
  ]);

  // Tout le dashboard se lit du point de vue de MON EQUIPE (resolue depuis
  // les cookies) et de SON championnat : un club aligne plusieurs equipes
  // (Seniors, U20...) dont les matchs, classements et joueurs ne se melangent
  // pas.
  const { equipe, saison: saisonChoisie, equipesDuChampionnat } =
    await resolveEquipePropre({ equipes, saisons, matchs });
  const clubPropreId = equipe?.clubId ?? CLUB_PROPRE_ID;
  const club = clubs.find((c: any) => c.id === clubPropreId);
  const clubNom = (id: string) => clubs.find((c: any) => c.id === id)?.nom ?? id;

  // Effectif de l'equipe : statistiques calculees sur SES matchs (pas les
  // cumuls de carriere de la fiche joueur).
  const effectif: any[] = equipe ? await api.effectifEquipe(equipe.id) : [];
  const estSaisonActive = saisonChoisie?.actif === true;
  // Le calendrier est ferme sur une saison passee (acces-pages.ts) : on ne le propose pas.
  const calendrierOuvert = pageAccessible("/calendrier", { mode: modeSaison(saisonChoisie, saisons.find((s: any) => s.actif) ?? null) });

  // Matchs et bilan de l'equipe.
  const { joues, aVenir } = equipe
    ? resultatsDeLEquipe(matchs, equipe.id)
    : { joues: [], aVenir: [] };
  const bilan = bilanDesResultats(joues);
  const dernier = joues[joues.length - 1];
  // Le prochain match : le plus proche a partir d'aujourd'hui. Un match passe dont la feuille n'est pas encore
  // importee n'est pas "a venir" : il est signale a part.
  const { prochain, aRenseigner } = prochainMatch(aVenir);
  const formeRecente: Issue[] = joues.slice(-10).map((r) => r.issue);

  // Classement du championnat de l'equipe, et ma ligne dedans.
  const lignes = lignesDuChampionnat(classement, equipesDuChampionnat);
  const maLigne = ligneDeLEquipe(lignes, equipe?.id);
  const tableauPoule = fenetreClassement(lignes, equipe?.id, 8);
  const diff = maLigne ? diffButs(maLigne) : bilan.bp - bilan.bc;

  // Joueurs : tops. La fatigue est un instantane du moment present :
  // elle n'a de sens que sur la saison active (cf. effectif()).
  const topFatigue = estSaisonActive ? plusFatigues(effectif, 5) : [];
  const topButeurs = [...effectif]
    .filter((j) => (j.buts ?? 0) > 0)
    .sort((a, b) => (b.buts ?? 0) - (a.buts ?? 0))
    .slice(0, 5);
  const topDiscipline = [...effectif]
    .filter((j) => (j.cartonsJaunes ?? 0) + (j.cartonsRouges ?? 0) > 0)
    .sort((a, b) =>
      ((b.cartonsJaunes ?? 0) + (b.cartonsRouges ?? 0) * 3)
      - ((a.cartonsJaunes ?? 0) + (a.cartonsRouges ?? 0) * 3))
    .slice(0, 5);
  const totalCJ = effectif.reduce((s, j) => s + (j.cartonsJaunes ?? 0), 0);
  const totalCR = effectif.reduce((s, j) => s + (j.cartonsRouges ?? 0), 0);
  // Les FMI n'ont pas toujours le tableau des buteurs : on le dit plutot
  // que d'afficher "aucun but" a une equipe qui en a marque 56.
  const butsAttribues = effectif.reduce((s, j) => s + (j.buts ?? 0), 0);
  const messageButeurs = bilan.bp > 0 && butsAttribues === 0
    ? "Buteurs non renseignés dans les feuilles de match importées."
    : "Pas de but inscrit cette saison.";

  // La course : les matchs du championnat seulement (une coupe ne rapporte pas de points), face au premier (au deuxieme si c'est nous).
  const championnat = matchsDuChampionnat(matchs, equipesDuChampionnat);
  const enChampionnat = equipe ? resultatsDeLEquipe(championnat, equipe.id) : { joues: [], aVenir: [] };
  const cumul = pointsCumules(enChampionnat.joues);
  const course: MatchCourse[] = enChampionnat.joues.map((r, i) => ({ ...r, adversaire: clubNom(r.advClubId), points: cumul[i] }));
  const ligneRival = lignes.find((l) => l.equipeId !== equipe?.id) ?? null;
  const pointsRival = ligneRival?.equipeId ? courbeRival(resultatsDeLEquipe(championnat, ligneRival.equipeId).joues, ligneRival.pts) : null;
  const rival = ligneRival && pointsRival ? { clubId: ligneRival.clubId, nom: clubNom(ligneRival.clubId), points: pointsRival } : null;
  const casesAVenir = prochain
    ? enChampionnat.aVenir.map((m) => ({ id: m.id, journee: (m.journee ?? "").replace(/\D/g, "") })).filter((m) => m.journee)
    : [];
  const serie = serieEnCours(joues);

  // Le prochain adversaire, face a face avec nous : seulement ce que le classement et les feuilles disent.
  const advClubId = prochain ? (prochain.equipeDomId === equipe?.id ? prochain.clubExt : prochain.clubDom) : null;
  const advEquipeId = prochain ? (prochain.equipeDomId === equipe?.id ? prochain.equipeExtId : prochain.equipeDomId) : null;
  const ligneAdv = lignes.find((l) => (advEquipeId ? l.equipeId === advEquipeId : l.clubId === advClubId)) ?? null;
  const aller = [...enChampionnat.joues].reverse().find((r) => r.advClubId === advClubId) ?? null;
  const dansJours = prochain ? joursAvant(parseDateMatch(prochain.date)) : null;

  // Indisponibles : ce que l'effectif dit deja (suspension calculee par l'API, joueur ecarte du calcul de fatigue). On ne lit pas les
  // dossiers medicaux ici : chaque lecture est tracee, et l'accueil s'ouvre a chaque connexion.
  const indisponibles = estSaisonActive ? effectif.flatMap((j) => {
    const etat = j.suspendu ? "Suspendu" : lireDetailFatigue(j.fatigueDetail)?.raison === "indisponible" ? "Indisponible" : null;
    return etat ? [{ id: j.id as string | null, numero: j.numeroFavori as number | null, nom: `${j.prenom ?? ""} ${j.nom}`.trim(), etat }] : [];
  }) : [];
  const maxTop = (items: { valeur: number }[]) => Math.max(1, ...items.map((i) => i.valeur));

  const premier = lignes[0];
  const retard = maLigne && premier ? premier.pts - maLigne.pts : 0;
  const parMatch = (total: number, n: number) => (n ? decimal(total / n, 1) : "–");

  return (
    <div className="space-y-5 fade-up-stagger">
      <RepriseAccueil />
      {/* Mon club, ma saison */}
      <header className="flex items-center gap-4">
        <ClubBadge clubId={clubPropreId} size={52} />
        <div className="min-w-0">
          <h1>
            <Link href={`/club/${clubPropreId}`} className="block font-display text-2xl font-bold leading-tight text-ink transition-colors hover:text-accent sm:text-[34px]">
              {club?.nom ?? "Club non défini"}
            </Link>
          </h1>
          {equipe ? (
            <p className="mt-0.5 text-[15px] text-muted">
              {[equipe.nom, equipe.competitionLibelle, saisonChoisie ? `saison ${saisonChoisie.nom}` : null].filter(Boolean).join(", ")}
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-amber">
              Aucune équipe sur cette saison : choisis-en une dans le sélecteur de la barre latérale.
            </p>
          )}
        </div>
      </header>

      {/* Prochaine echeance : le match, quoi en faire, et les deux equipes face a face */}
      <section className="panel p-5 sm:p-6">
        {prochain && advClubId ? (
          <div className="grid items-center gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="text-[15px] text-muted">
                Prochaine échéance
                {prochain.journee && prochain.journee !== "—" ? `, journée ${prochain.journee.replace(/\D/g, "") || prochain.journee}` : prochain.competition ? `, ${prochain.competition}` : ""}
                {dansJours === null ? "" : dansJours === 0 ? ", aujourd'hui" : dansJours === 1 ? ", demain" : `, dans ${dansJours} jours`}
              </p>
              <h2 className="mt-1 text-balance font-display text-[28px] font-bold leading-[1.1] text-ink sm:text-[36px]">
                {prochain.equipeDomId === equipe?.id ? <>{club?.nom ?? "Mon club"} contre {clubNom(advClubId)}</> : <>{clubNom(advClubId)} contre {club?.nom ?? "Mon club"}</>}
              </h2>
              <p className="mt-2 text-[15px] text-muted">
                {[
                  `${majuscule(dateLongueFr(prochain.date) || "Date à fixer")}${prochain.heure ? ` à ${prochain.heure.replace(":", "h")}` : ""}`,
                  prochain.terrain || (prochain.equipeDomId === equipe?.id ? "à domicile" : "à l'extérieur"),
                ].join(", ")}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={`/rapports/prematch/${advClubId}?matchId=${prochain.id}`} className="btn btn-primary">Rapport pré-match</Link>
                <Link href={`/matchs/${prochain.id}`} className="btn">Fiche du match</Link>
              </div>
            </div>
            <FaceAFace nous={{ clubId: clubPropreId, nom: club?.nom ?? "Mon club" }} eux={{ clubId: advClubId, nom: clubNom(advClubId) }} lignes={[
              ["Classement", maLigne ? `${ordinal(maLigne.rang)}, ${maLigne.pts} pts` : "–", ligneAdv ? `${ordinal(ligneAdv.rang)}, ${ligneAdv.pts} pts` : "–"],
              ["Buts par match", maLigne ? parMatch(maLigne.bp, maLigne.joues) : parMatch(bilan.bp, bilan.joues), ligneAdv ? parMatch(ligneAdv.bp, ligneAdv.joues) : "–"],
              ...(aller ? [["Déjà joué", aller.butsMarques, aller.butsEncaisses] as [string, React.ReactNode, React.ReactNode]] : []),
              ["Forme", <Forme key="n" values={maLigne?.forme ?? formeRecente} />, ligneAdv?.forme?.length ? <Forme key="e" values={ligneAdv.forme} /> : "–"],
            ]} />
          </div>
        ) : (
          <div>
            <p className="text-[15px] text-muted">Prochaine échéance</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink">Aucun match à venir</h2>
            <p className="mt-1 max-w-xl text-[15px] text-muted">
              {calendrierOuvert ? "Ajoute le prochain match depuis le calendrier, ou importe une feuille de match."
                : "Aucun match programmé sur cette saison. Importe une feuille de match."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {calendrierOuvert && <Link href="/calendrier" className="btn btn-primary">Ouvrir le calendrier</Link>}
              <Link href="/import" className="btn">Importer une feuille FMI</Link>
            </div>
          </div>
        )}
        {aRenseigner.length > 0 && (
          <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
            {aRenseigner.length} match{aRenseigner.length > 1 ? "s" : ""} passé{aRenseigner.length > 1 ? "s" : ""} sans feuille :{" "}
            <Link href="/matchs" className="text-accent underline underline-offset-2">importe leur feuille ou saisis le score</Link>.
          </p>
        )}
      </section>

      {/* Les chiffres de la saison */}
      <BandeChiffres aria-label="Les chiffres de la saison" chiffres={[
        {
          label: "Classement", valeur: maLigne ? ordinal(maLigne.rang) : "–",
          note: maLigne ? `sur ${lignes.length}${retard > 0 ? `, à ${retard} point${retard > 1 ? "s" : ""} du premier` : maLigne.rang === 1 ? ", en tête" : ""}` : "pas de classement",
        },
        { label: "Points", valeur: maLigne?.pts ?? bilan.pts, note: <RepartitionBar v={bilan.v} n={bilan.n} d={bilan.d} /> },
        { label: "Différence de buts", valeur: signe(diff), note: `${maLigne?.bp ?? bilan.bp} marqués, ${maLigne?.bc ?? bilan.bc} encaissés` },
        { label: "Buts par match", valeur: parMatch(bilan.bp, bilan.joues), note: `${parMatch(bilan.bc, bilan.joues)} encaissé${bilan.joues && bilan.bc / bilan.joues >= 2 ? "s" : ""}, ${bilan.joues} match${bilan.joues > 1 ? "s" : ""} joué${bilan.joues > 1 ? "s" : ""}` },
        { label: "Série", valeur: serie?.longueur ?? "–", note: serie ? libelleSerieIssue(serie.issue, serie.longueur) : "aucun match joué" },
        { label: "Cartons", valeur: totalCJ + totalCR, note: <span className="flex gap-3"><NbCartons couleur="jaune" n={totalCJ} zero /><NbCartons couleur="rouge" n={totalCR} zero /></span> },
      ]} />

      {course.length > 0 && <CourseEnTete clubId={clubPropreId} matchs={course} rival={rival} aVenir={casesAVenir} />}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Les lignes du classement autour de la mienne */}
        {tableauPoule.length > 0 && (
          <section className="panel p-5">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">Classement</h2>
                <p className="mt-0.5 text-[13px] text-muted">
                  {[equipe?.competitionLibelle ?? "Championnat", equipe?.poule ? `poule ${equipe.poule}` : null, saisonChoisie?.nom].filter(Boolean).join(", ")}
                </p>
              </div>
              <Link href="/classement" className="shrink-0 text-sm text-ink underline underline-offset-4 hover:text-accent">Tout voir</Link>
            </div>
            <table className="table-fm table-compact sm:[&_td]:px-1.5! sm:[&_th]:px-1.5!">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Club</th>
                  <th className="text-right max-sm:hidden">J</th>
                  <th className="text-right max-sm:hidden">V</th>
                  <th className="text-right max-sm:hidden">N</th>
                  <th className="text-right max-sm:hidden">D</th>
                  <th className="text-right max-sm:hidden">+/-</th>
                  <th className="text-right">Pts</th>
                  <th className="text-right max-sm:hidden lg:max-xl:hidden">Forme</th>
                </tr>
              </thead>
              <tbody>
                {tableauPoule.map((l) => (
                  <tr key={l.equipeId ?? l.clubId} className={l.equipeId === equipe?.id ? "is-mine" : ""}>
                    <td className="tabular-nums text-muted">{l.rang}</td>
                    <td>
                      <Link href={`/club/${l.clubId}`} className="flex items-center gap-2.5 transition-colors hover:text-accent">
                        <ClubBadge clubId={l.clubId} size={24} />
                        <span className={l.equipeId === equipe?.id ? "font-medium" : ""}>{clubNom(l.clubId)}</span>
                      </Link>
                    </td>
                    <td className="text-right tabular-nums text-muted max-sm:hidden">{l.joues}</td>
                    <td className="text-right tabular-nums text-muted max-sm:hidden">{l.v}</td>
                    <td className="text-right tabular-nums text-muted max-sm:hidden">{l.n}</td>
                    <td className="text-right tabular-nums text-muted max-sm:hidden">{l.d}</td>
                    <td className="text-right tabular-nums text-muted max-sm:hidden">{signe(diffButs(l))}</td>
                    <td className="text-right font-display text-xl font-semibold leading-none tabular-nums text-ink">{l.pts}</td>
                    <td className="text-right max-sm:hidden lg:max-xl:hidden"><FormeStrip values={(l.forme ?? []).slice(-5)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <div className="space-y-5">
          <section className="panel p-5">
            <h2 className="font-display text-xl font-bold text-ink">Dernier match</h2>
            {dernier ? (
              <Link href={`/matchs/${dernier.matchId}`} className="group mt-3 flex items-center gap-3">
                <ClubBadge clubId={dernier.advClubId} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-snug text-ink transition-colors group-hover:text-accent">{clubNom(dernier.advClubId)}</span>
                  <span className="block text-[13px] text-muted">
                    {[dernier.journee.replace(/\D/g, "") ? `Journée ${dernier.journee.replace(/\D/g, "")}` : null, dernier.lieu.toLowerCase(), dateCourteFr(dernier.date)].filter(Boolean).join(", ")}
                  </span>
                </span>
                <span className="whitespace-nowrap font-display text-[32px] font-bold leading-none tabular-nums text-ink">{dernier.butsMarques}<span className="mx-1 text-faint">–</span>{dernier.butsEncaisses}</span>
                <span className={`pill-${dernier.issue.toLowerCase() as "v" | "n" | "d"}`}>{dernier.issue}</span>
              </Link>
            ) : (
              <p className="mt-2 text-sm text-muted">Aucun match joué.</p>
            )}
          </section>

          {estSaisonActive && (
            <section className="panel p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-ink">Indisponibles</h2>
                {effectif.length > 0 && <span className="text-[13px] tabular-nums text-muted">{indisponibles.length} sur {effectif.length}</span>}
              </div>
              {indisponibles.length === 0 ? <p className="mt-2 text-sm text-muted">Tout l'effectif est disponible.</p> : (
                <ul className="mt-2 divide-y divide-line">
                  {indisponibles.slice(0, 6).map((j) => (
                    <li key={j.id ?? j.nom} className="flex items-center gap-3 py-2">
                      <span className="w-6 font-display text-base font-semibold tabular-nums text-muted">{j.numero ?? "–"}</span>
                      <span className="min-w-0">
                        {j.id ? <Link href={`/joueur/${j.id}`} className="block text-ink hover:text-accent">{j.nom}</Link> : <span className="block text-ink">{j.nom}</span>}
                        <span className="block text-[13px] text-muted">{j.etat}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {indisponibles.length > 6 && <Link href="/effectif" className="mt-2 inline-block text-sm text-ink underline underline-offset-4">Voir l'effectif</Link>}
            </section>
          )}
        </div>
      </div>

      {/* Joueurs : fatigue a surveiller, buteurs, discipline */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <TopList
          title="Fatigue" note="sur 100, estimation"
          empty={estSaisonActive
            ? "Pas de charge récente connue (matchs ou séances des 4 dernières semaines)."
            : "La fatigue est un instantané : elle n'existe que sur la saison active."}
          items={topFatigue.map((j: any) => ({
            id: j.id, nom: `${j.prenom ?? ""} ${j.nom}`.trim(), valeur: j.scoreFatigue, alerte: (j.scoreFatigue ?? 0) >= 75,
          }))}
          max={100}
        />
        <TopList
          title="Buteurs" note="buts"
          empty={messageButeurs}
          items={topButeurs.map((j: any) => ({ id: j.id, nom: `${j.prenom ?? ""} ${j.nom}`.trim(), valeur: j.buts ?? 0 }))}
          max={maxTop(topButeurs.map((j: any) => ({ valeur: j.buts ?? 0 })))}
        />
        <TopList
          title="Indiscipline" note="cartons de la saison"
          empty="Pas de carton reçu."
          items={topDiscipline.map((j: any) => ({
            id: j.id, nom: `${j.prenom ?? ""} ${j.nom}`.trim(), dessin: <Cartons jaunes={j.cartonsJaunes} rouges={j.cartonsRouges} />,
          }))}
          max={1}
        />
      </section>
    </div>
  );
}

/* ============================================================
   COMPOSANTS INTERNES
   ============================================================ */

const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);
const signe = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Repartition victoires / nuls / defaites : une barre fine en trois segments, et les trois nombres. */
function RepartitionBar({ v, n, d }: { v: number; n: number; d: number }) {
  const total = Math.max(1, v + n + d);
  const seg = (x: number, couleur: string) => x > 0 && <span className={`h-full ${couleur}`} style={{ width: `${(x / total) * 100}%` }} />;
  return (
    <span className="block">
      <span className="tabular-nums">{v} V, {n} N, {d} D</span>
      <span aria-hidden className="mt-1.5 flex h-1 max-w-[140px] gap-0.5 overflow-hidden rounded-sm">{seg(v, "bg-win")}{seg(n, "bg-draw")}{seg(d, "bg-loss")}</span>
    </span>
  );
}

/** Les cinq derniers matchs, les trois derniers sur telephone : deux series de cinq n'y tiennent pas cote a cote. */
function Forme({ values }: { values: Issue[] }) {
  return (
    <>
      <span className="max-sm:hidden"><FormeStrip values={values.slice(-5)} /></span>
      <span className="sm:hidden"><FormeStrip values={values.slice(-3)} /></span>
    </>
  );
}

type LigneFace = [string, React.ReactNode, React.ReactNode];

/** Les deux equipes du prochain match, critere par critere. */
function FaceAFace({ nous, eux, lignes }: { nous: { clubId: string; nom: string }; eux: { clubId: string; nom: string }; lignes: LigneFace[] }) {
  return (
    <table className="w-full table-fixed text-[15px]">
      <caption className="sr-only">{nous.nom} et {eux.nom} face à face</caption>
      <thead>
        <tr className="border-b border-line text-[13px] text-muted">
          <td className="w-[28%]" />
          {[nous, eux].map((c) => (
            <th key={c.clubId} scope="col" className="pb-2 pl-2 font-normal">
              <span className="flex items-center justify-end gap-2"><ClubBadge clubId={c.clubId} size={20} /><span className="truncate">{c.nom}</span></span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lignes.map(([titre, a, b]) => (
          <tr key={titre} className="border-b border-line last:border-0">
            <th scope="row" className="py-2 text-left font-normal text-muted">{titre}</th>
            <td className="py-2 pl-2 text-right tabular-nums text-ink">{a}</td>
            <td className="py-2 pl-2 text-right tabular-nums text-ink">{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Quelques joueurs, une ligne chacun : le nom, une barre, la valeur (ou un dessin a la place des deux). */
function TopList({ title, note, items, empty, max }: {
  title: string; note: string; empty: string; max: number;
  items: { id: string | null; nom: string; valeur?: number; alerte?: boolean; dessin?: React.ReactNode }[];
}) {
  return (
    <div className="panel p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-ink">{title}</h2>
        <span className="text-[13px] text-muted">{note}</span>
      </div>
      {items.length === 0 ? <p className="mt-2 text-sm leading-relaxed text-muted">{empty}</p> : (
        <ul className="mt-2 divide-y divide-line">
          {items.map((it, i) => (
            <li key={it.id ?? `${it.nom}-${i}`} className="flex min-h-11 items-center gap-3 py-2">
              {/* Un joueur vu dans les feuilles mais absent de la table des profils n'a pas de fiche. */}
              <span className="min-w-0 flex-1">
                {it.id ? <Link href={`/joueur/${it.id}`} className="text-ink hover:text-accent">{it.nom}</Link> : <span className="text-ink">{it.nom}</span>}
              </span>
              {it.dessin ?? (
                <>
                  <span aria-hidden className="h-2 w-[30%] shrink-0 overflow-hidden rounded-full bg-panel3">
                    <span className={`block h-full rounded-full ${it.alerte ? "bg-danger" : "bg-faint"}`} style={{ width: `${Math.max(4, ((it.valeur ?? 0) / max) * 100)}%` }} />
                  </span>
                  <span className="w-7 text-right font-display text-lg font-semibold leading-none tabular-nums text-ink">{it.valeur}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
