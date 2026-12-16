// src/features/exercices/components/SemainePage.tsx
//
// Route /entrainements/semaine : la semaine planifiee de l'equipe propre. Tout est lu cote serveur : seances planifiees de la
// semaine, bibliotheque, matchs de l'equipe et, pour le prochain match, le rapport pre-match dont on tire les constats.

import { api } from "@/shared/lib/api";
import { dateVersIso } from "@/features/calendrier/lib/calendrier";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";
import { estMatchJoue } from "@/features/matchs/lib/match-joue";

import { constatsDuMatch } from "../lib/constats-match";
import { joursDeLaSemaine, lundiDemande } from "../lib/semaine";
import type { MatchSemaine } from "./MatchCarte";
import { OngletsEntrainements } from "./OngletsEntrainements";
import { Semaine } from "./Semaine";

/** Aujourd'hui, a l'heure de Paris : le serveur tourne en UTC, et « la semaine en cours » se juge sur le calendrier du club. */
const aujourdhuiParis = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

export default async function SemainePage({ searchParams }: { searchParams: Promise<{ semaine?: string }> }) {
  const { semaine } = await searchParams;
  const aujourdhui = aujourdhuiParis();
  const lundi = lundiDemande(semaine, aujourdhui);
  const jours = joursDeLaSemaine(lundi);

  const [equipes, saisons, matchs, clubs, exercices, referentiel] = await Promise.all([
    api.equipes(), api.saisons(), api.matchs(), api.clubs(), api.exercices(), api.referentielExercices(),
  ]);
  const { equipe } = await resolveEquipePropre({ equipes, saisons, matchs });

  if (!equipe) {
    return (
      <div className="space-y-5 fade-up">
        <header><h1 className="font-display text-2xl font-bold text-ink">Entraînements</h1></header>
        <OngletsEntrainements actif="semaine" />
        <section className="panel border-l-2 border-amber p-6 text-sm text-muted">Aucune équipe sélectionnée. Choisis ton équipe dans le sélecteur en bas de la barre latérale.</section>
      </div>
    );
  }

  const nomClub = (id: string) => clubs.find((c) => c.id === id)?.nom ?? "Adversaire";
  const duJour = (m: { date: string }) => dateVersIso(m.date);
  const matchsSemaine = matchs
    .filter((m) => (m.equipeDomId === equipe.id || m.equipeExtId === equipe.id) && jours.includes(duJour(m) ?? ""))
    .sort((a, b) => (duJour(a) ?? "").localeCompare(duJour(b) ?? ""));

  const [seances, planning, rapport] = await Promise.all([
    api.seancesPlanifiees(equipe.id, jours[0], jours[6]),
    api.planningEquipe(equipe.id),
    // Le rapport pre-match ne sert qu'au prochain match de la semaine, pas a un match deja joue.
    (async () => {
      const prochain = matchsSemaine.find((m) => !estMatchJoue(m));
      if (!prochain) return null;
      const adversaire = prochain.equipeDomId === equipe.id ? prochain.clubExt : prochain.clubDom;
      return api.prematch(equipe.id, adversaire, prochain.id);
    })(),
  ]);

  const matchsVue: MatchSemaine[] = matchsSemaine.map((m) => {
    const domicile = m.equipeDomId === equipe.id;
    const joue = estMatchJoue(m);
    const nous = domicile ? m.scoreDom : m.scoreExt;
    const eux = domicile ? m.scoreExt : m.scoreDom;
    return {
      id: m.id, date: duJour(m) ?? "", heure: m.heure ?? null, adversaire: nomClub(domicile ? m.clubExt : m.clubDom), domicile, joue,
      score: joue ? `${nous}-${eux}` : null, rang: !joue ? (rapport?.adversaire.rang ?? null) : null,
    };
  });

  return (
    <Semaine
      key={lundi}
      equipe={{ id: equipe.id, nom: equipe.nom, libelle: `${equipe.nom}${equipe.competitionLibelle ? ` · ${equipe.competitionLibelle}` : ""}` }}
      lundi={lundi} aujourdhui={aujourdhui} seances={seances} exercices={exercices} referentiel={referentiel}
      matchs={matchsVue} constats={constatsDuMatch(rapport)} habituel={planning.planning}
    />
  );
}
