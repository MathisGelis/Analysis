// src/features/matchs/components/MatchsPage.tsx
//
// Liste des matchs — restreinte au CHAMPIONNAT PROPRE (meme saison,
// meme competition, meme poule que l'equipe propre selectionnee).
// Utilise le composant MatchsTable qui filtre par saison et permet
// des filtres complementaires (Equipe, Journee).
//
// Sur une nouvelle saison sans matchs joues, le tableau est VIDE
// (comportement voulu) et le filtre "Equipe" ne montre que les
// equipes du championnat courant (Seniors D2 uniquement, pas U18 etc).

import Link from "next/link";
import { Upload } from "lucide-react";

import { api } from "@/shared/lib/api";
import { getOwnSaisonIdServer } from "@/features/equipes/lib/own-equipe";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";

import { matchsDeLaListe } from "../lib/matchs-equipe";
import { MatchsTable } from "./MatchsTable";

export default async function MatchsPage() {
  const OWN_SAISON_ID = await getOwnSaisonIdServer();

  const [matchs, clubs, saisons, equipes] = await Promise.all([
    api.matchs(),
    api.clubs(),
    api.saisons(),
    api.equipes(),
  ]);

  const { equipe: equipePropre, equipesDuChampionnat } =
    await resolveEquipePropre({ equipes, saisons, matchs });

  // Filtre matchs et equipes par championnat propre.
  let matchsFiltres = matchs;
  let equipesFiltres = equipes;
  if (equipePropre) {
    matchsFiltres = matchs.filter((m: any) =>
      (m.equipeDomId && equipesDuChampionnat.has(m.equipeDomId))
      || (m.equipeExtId && equipesDuChampionnat.has(m.equipeExtId)),
    );
    // Equipes du switcher : uniquement celles du championnat (=
    // adversaires possibles). Sur une nouvelle saison sans matchs
    // encore, la liste contient au moins ma propre equipe.
    equipesFiltres = equipes.filter((e: any) => equipesDuChampionnat.has(e.id));
  } else if (OWN_SAISON_ID) {
    // Pas d'equipe resolue mais une saison est choisie : filtre au
    // moins par saison pour eviter d'afficher toutes saisons.
    matchsFiltres = matchs.filter((m: any) => (m.saisonId ?? null) === OWN_SAISON_ID);
    equipesFiltres = equipes.filter((e: any) => (e.saisonId ?? null) === OWN_SAISON_ID);
  }

  // La liste ne montre que les matchs joues et le prochain match a jouer de mon equipe (le reste du calendrier est dans Calendrier).
  matchsFiltres = matchsDeLaListe(matchsFiltres, equipePropre?.id ?? null);

  const headerLibelle = equipePropre
    ? `${equipePropre.competitionLibelle ?? equipePropre.nom}${equipePropre.poule ? ` · Poule ${equipePropre.poule}` : ""}`
    : "Aucun championnat sélectionné";

  return (
    <div className="space-y-6 fade-up">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Matchs de la saison</h1>
          <p className="mt-1 text-sm text-muted">{headerLibelle}</p>
        </div>
        <Link href="/import" className="btn btn-accent">
          <Upload size={14}/> Importer une feuille FMI
        </Link>
      </header>

      {matchsFiltres.length === 0 ? (
        <section className="panel p-8 text-center">
          <div className="text-sm text-muted mb-2">
            Aucun match pour l'instant sur cette saison.
          </div>
          <p className="text-xs text-faint max-w-md mx-auto">
            Le tableau se remplit automatiquement au fur et à mesure
            des imports de feuilles FMI. C'est normal en début de
            saison — importe une première FMI pour démarrer.
          </p>
        </section>
      ) : (
        <MatchsTable
          matchs={matchsFiltres}
          clubs={clubs}
          saisons={saisons}
          equipes={equipesFiltres}
        />
      )}
    </div>
  );
}
