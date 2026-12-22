// src/features/classement/components/ClassementPage.tsx
//
// Le classement est strictement filtre sur la poule de l'equipe propre
// (selectionnee dans le switcher en bas de la sidebar). Si le cookie
// n'est pas encore pose au 1er chargement, resolveEquipePropre infere
// l'equipe : la plus active de mon club dans la saison active.

import { api } from "@/shared/lib/api";
import { getOwnClubIdServer } from "@/features/equipes/lib/own-club";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";
import { estEquipeDeCoupe } from "@/features/equipes/lib/empreinte-equipe";
import { matchsDuChampionnat } from "@/features/classement/lib/classement";
import { CHAMPS_JOUEUR_CLASSEMENT, CHAMPS_MATCH_CLASSEMENT, garder } from "@/features/classement/lib/allegement";

import { ClassementTabs } from "./ClassementTabs";

export default async function Classement() {
  const CLUB_PROPRE_ID = await getOwnClubIdServer();

  const [classementBrut, clubs, matchs, equipes, saisons] = await Promise.all([
    api.classement(),
    api.clubs(),
    api.matchs(),
    api.equipes(),
    api.saisons(),
  ]);

  // Equipe propre + championnat : resolution centralisee (cookie, equivalent
  // sur la saison choisie, sinon equipe la plus active de mon club).
  const { equipe: equipePropre, equipesDuChampionnat } =
    await resolveEquipePropre({ equipes, saisons, matchs });

  // Filtre strict : meme saison + meme competitionLibelle + meme poule
  // que l'equipe propre.
  // Sans equipe resolue, rien a montrer : le classement brut melange toutes les saisons et tous les championnats.
  let classement: typeof classementBrut = [];
  // Matchs et joueurs filtres pour les sous-onglets (stats equipes / joueurs).
  // Sans ce filtre, les sous-onglets melangent toutes les saisons et
  // les joueurs des autres clubs.
  let matchsChampionnat: typeof matchs = [];
  // Stats joueurs : calculees par le backend sur les seuls matchs de CE
  // championnat. Les compteurs de api.joueurs() sont des cumuls de
  // carriere, ils fausseraient l'onglet.
  let joueursDuChampionnat: any[] = [];
  if (equipePropre) {
    joueursDuChampionnat = await api.joueursChampionnat(equipePropre.id);
    classement = classementBrut.filter((l: any) =>
      l.equipeId && equipesDuChampionnat.has(l.equipeId),
    );
    matchsChampionnat = matchsDuChampionnat(matchs, equipesDuChampionnat);
  }

  // Recompose la valeur a afficher dans le header.
  const headerLibelle = equipePropre
    ? `${equipePropre.competitionLibelle ?? equipePropre.nom}${equipePropre.poule ? ` · Poule ${equipePropre.poule}` : ""}`
    : "Aucune équipe sélectionnée";

  return (
    <div className="space-y-6 fade-up">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink">Classement</h1>
        <div className="h-section mt-1">{headerLibelle}</div>
        {equipePropre && classement.length === 0 && estEquipeDeCoupe(equipePropre) && (
          <p className="text-xs text-faint mt-2">
            Cette équipe joue une coupe : une coupe n'a pas de classement. Choisis une équipe de championnat dans
            le sélecteur en bas à gauche pour voir son classement.
          </p>
        )}
        {equipePropre && classement.length === 0 && !estEquipeDeCoupe(equipePropre) && (
          <p className="text-xs text-faint mt-2">
            Aucune ligne de classement pour cette compétition.
            Vérifie que les matchs ont bien été importés et lance un
            rebuild si nécessaire ({" "}
            <code className="text-accent">POST /api/derivation/rebuild</code>
            ).
          </p>
        )}
      </header>

      <ClassementTabs
        classement={classement}
        clubs={clubs}
        matchs={garder(matchsChampionnat, CHAMPS_MATCH_CLASSEMENT)}
        joueurs={garder(joueursDuChampionnat, CHAMPS_JOUEUR_CLASSEMENT)}
        ownClubId={CLUB_PROPRE_ID}
        equipeId={equipePropre?.id ?? null}
      />
    </div>
  );
}
