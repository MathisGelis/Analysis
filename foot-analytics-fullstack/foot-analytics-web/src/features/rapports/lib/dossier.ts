// Dossier d'un club : trois documents ouverts depuis la page Rapports et relies par les memes onglets. Pre-match
// (prochain match contre ce club) : ferme sur une saison passee et absent pour mon propre club ; analyse (rapport
// d'equipe) ; scouting (notes d'observation). Fonctions pures.

export type DocumentDossier = "prematch" | "equipe" | "scouting";

export interface OngletDossier {
  id: DocumentDossier;
  label: string;
  href: string;
}

export interface OptionsDossier {
  /** Mon propre club : pas de pre-match (on ne prepare pas un match contre soi), ni de scouting. */
  monClub?: boolean;
  /** Le pre-match est ouvert (saison en cours ou a venir). */
  prematchOuvert: boolean;
  /** Le match a preparer (le prochain contre ce club), pour pre-remplir le rapport pre-match. */
  matchId?: string | null;
}

/** Les documents disponibles pour ce club, dans l'ordre de lecture habituel. */
export function ongletsDuDossier(clubId: string, o: OptionsDossier): OngletDossier[] {
  const onglets: OngletDossier[] = [];
  if (!o.monClub && o.prematchOuvert) {
    onglets.push({ id: "prematch", label: "Pré-match", href: `/rapports/prematch/${clubId}${o.matchId ? `?matchId=${encodeURIComponent(o.matchId)}` : ""}` });
  }
  onglets.push({ id: "equipe", label: "Analyse d'équipe", href: `/rapports/equipe/${clubId}` });
  if (!o.monClub) onglets.push({ id: "scouting", label: "Scouting", href: `/club/${clubId}/scouting` });
  return onglets;
}
