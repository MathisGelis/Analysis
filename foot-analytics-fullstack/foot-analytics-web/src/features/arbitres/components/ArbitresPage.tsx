// src/features/arbitres/components/ArbitresPage.tsx
//
// Liste filtrable des arbitres ayant officie dans le championnat de
// mon equipe propre. Les stats affichees sont decomposees sur ce
// championnat (et non un cumul global toutes saisons). Pour comparer
// le profil d'un arbitre entre saisons, voir sa fiche detaillee.

import { api } from "@/shared/lib/api";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";
import { restreindreAuChampionnat } from "@/features/arbitres/lib/arbitres-liste";

import { ArbitresFiltrable } from "./ArbitresFiltrable";

export default async function ArbitresList() {
  const [arbitres, equipes, saisons, matchs] = await Promise.all([
    api.arbitres(),
    api.equipes(),
    api.saisons(),
    api.matchs(),
  ]);

  // Championnat propre : resolution centralisee (meme regles que /classement).
  const { equipe: equipePropre, championnat } =
    await resolveEquipePropre({ equipes, saisons, matchs });

  // Seuls les arbitres du championnat (et leur participation a celui-ci) traversent vers le client.
  const arbitresChamp = restreindreAuChampionnat(arbitres as any[], championnat);

  const headerLibelle = equipePropre
    ? `${equipePropre.competitionLibelle ?? equipePropre.nom}${equipePropre.poule ? ` · Poule ${equipePropre.poule}` : ""}`
    : "Aucune équipe sélectionnée";

  return (
    <div className="space-y-6 fade-up">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink">
          Arbitres
        </h1>
        <p className="mt-1 text-sm text-muted">{headerLibelle}</p>
      </header>

      {arbitres.length === 0 ? (
        <section className="panel p-8 text-sm text-muted text-center">
          Aucun arbitre en base. Les arbitres sont automatiquement ajoutés
          à chaque import de feuille FMI.
        </section>
      ) : (
        <ArbitresFiltrable arbitres={arbitresChamp as any} championnat={championnat} />
      )}

    </div>
  );
}
