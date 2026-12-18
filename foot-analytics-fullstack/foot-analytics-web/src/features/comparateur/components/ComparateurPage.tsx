// src/features/comparateur/components/ComparateurPage.tsx
//
// Route /comparateur : les joueurs du championnat de l'equipe choisie (stats de la poule, saison choisie) et les joueurs a comparer, lus
// dans l'URL (?j=a,b,c). Pour ceux de mon club, les stats saisies en direct (tirs, xG, passes cles...) s'ajoutent : l'app ne les a que
// pour mes joueurs.

import { api } from "@/shared/lib/api";
import { resolveEquipePropre } from "@/features/equipes/lib/resolve-equipe-propre";
import type { StatsJoueurDirect } from "@/features/analyse-jeu/lib/data-hub-types";

import { cleJoueur, type JoueurChamp, lireSelection } from "../lib/comparateur";
import { Comparateur } from "./Comparateur";

export default async function ComparateurPage({ searchParams }: { searchParams: Promise<{ j?: string | string[] }> }) {
  const { j } = await searchParams;
  const cles = lireSelection(j);
  const [equipes, saisons, matchs] = await Promise.all([api.equipes(), api.saisons(), api.matchs()]);
  const { equipe } = await resolveEquipePropre({ equipes, saisons, matchs });
  if (!equipe) {
    return (
      <div className="space-y-5 fade-up">
        <h1 className="font-display text-2xl font-bold text-ink">Comparateur de joueurs</h1>
        <section className="panel border-l-2 border-amber p-6 text-sm text-muted">Aucune équipe sélectionnée. Choisis ton équipe dans le sélecteur en bas de la barre latérale.</section>
      </div>
    );
  }

  const brut = (await api.joueursChampionnat(equipe.id)) as (JoueurChamp & { moins15?: boolean })[];
  // Seulement ce que le comparateur lit : le reste de la fiche ne quitte pas le serveur. Un joueur de moins de 15 ans d'un autre
  // club (que l'API ne nomme que par son prenom et une initiale) n'est pas comparable.
  const pool: JoueurChamp[] = brut.filter((p) => !p.moins15).map((p) => ({
    id: p.id ?? null, licence: p.licence ?? null, nom: p.nom, prenom: p.prenom ?? null, clubId: p.clubId, poste: p.poste ?? null, numeroFavori: p.numeroFavori ?? null,
    matchs: p.matchs ?? 0, titularisations: p.titularisations ?? 0, minutes: p.minutes ?? 0, buts: p.buts ?? 0, passesDecisives: p.passesDecisives ?? 0,
    cartonsJaunes: p.cartonsJaunes ?? 0, cartonsRouges: p.cartonsRouges ?? 0,
  }));

  const choisis = cles.map((k) => pool.find((p) => cleJoueur(p) === k)).filter((p): p is JoueurChamp => !!p);
  const directs: Record<string, StatsJoueurDirect | null> = {};
  await Promise.all(
    choisis
      .filter((p) => p.id && p.clubId === equipe.clubId)
      .map(async (p) => {
        try { directs[cleJoueur(p)] = (await api.statsJoueurDirect(p.id as string, equipe.saisonId)).stats; } catch { directs[cleJoueur(p)] = null; }
      }),
  );

  const libelle = `${equipe.nom}${equipe.competitionLibelle ? ` · ${equipe.competitionLibelle}` : ""}`;
  return <Comparateur pool={pool} cles={choisis.map(cleJoueur)} directs={directs} monClubId={equipe.clubId} libelleChampionnat={libelle} />;
}
