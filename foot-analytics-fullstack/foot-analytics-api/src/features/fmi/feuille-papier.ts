// src/features/fmi/feuille-papier.ts
//
// Met une feuille papier saisie a la main dans la forme de la sortie du parseur FMI, pour suivre le meme chemin d'import.

import type { FeuillePapierDto, LigneJoueurPapierDto } from "./feuille-papier.dto";

const ROLES_OFFICIELS: Record<string, string> = {
  centre: "Arbitre centre",
  assistant1: "Arbitre assistant 1",
  assistant2: "Arbitre assistant 2",
  remplacant: "Arbitre remplacant",
};

/** « 2026-01-18 » -> « 18/01/2026 » ; une date deja au format de la feuille est laissee telle quelle. */
export function dateVersFeuille(date: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : date;
}

function heureVersFeuille(heure?: string): string | null {
  if (!heure) return null;
  const m = /^(\d{1,2})[:hH](\d{2})$/.exec(heure);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

function nomAffiche(l: LigneJoueurPapierDto): string {
  return [l.nom.trim().toUpperCase(), (l.prenom ?? "").trim()].filter(Boolean).join(" ");
}

function compo(lignes: LigneJoueurPapierDto[]) {
  return lignes
    .filter((l) => l.nom.trim())
    .map((l) => ({
      numero: l.numero ?? null,
      nom: l.nom.trim().toUpperCase(),
      prenom: (l.prenom ?? "").trim(),
      licence: l.licence ?? null,
      titulaire: l.titulaire,
      capitaine: l.capitaine === true,
    }));
}

export function feuillePapierVersParse(dto: FeuillePapierDto) {
  const cotes = [
    { equipe: dto.equipeRecevante, lignes: dto.compoRecevante },
    { equipe: dto.equipeVisiteuse, lignes: dto.compoVisiteuse },
  ];
  const cartons: any[] = [];
  const blessures: any[] = [];
  for (const { equipe, lignes } of cotes) {
    for (const l of lignes) {
      if (!l.nom.trim()) continue;
      if (l.carton) {
        cartons.push({
          equipe,
          licence: l.licence ?? null,
          joueur: nomAffiche(l),
          numero: l.numero ?? null,
          motif: null,
          couleur: l.carton,
          minute: l.minuteCarton ?? null,
          arret: null,
        });
      }
      // Seul le fait « blesse » est retenu : jamais le type de blessure.
      if (l.blesse) blessures.push({ equipe, joueur: nomAffiche(l), minute: null });
    }
  }
  const banc = (liste: FeuillePapierDto["bancRecevant"], equipe: "recevante" | "visiteuse") =>
    (liste ?? [])
      .filter((s) => s.nomComplet.trim())
      .map((s) => ({ nom_complet: s.nomComplet.trim(), licence: s.licence ?? null, fonction: s.fonction, equipe }));

  return {
    numero_match: dto.numeroMatch,
    equipe_recevante: dto.equipeRecevante.trim(),
    equipe_visiteuse: dto.equipeVisiteuse.trim(),
    score_recevant: dto.scoreRecevant,
    score_visiteur: dto.scoreVisiteur,
    date: dateVersFeuille(dto.date),
    heure: heureVersFeuille(dto.heure),
    competition: dto.competition?.trim() || null,
    poule: dto.poule?.trim() || null,
    journee: dto.journee?.trim() || null,
    terrain: dto.terrain?.trim() || null,
    compo_recevante: compo(dto.compoRecevante),
    compo_visiteuse: compo(dto.compoVisiteuse),
    cartons,
    blessures,
    remplacements: [],
    buteurs: [],
    officiels: (dto.officiels ?? [])
      .filter((o) => o.nomComplet.trim())
      .map((o) => ({ role: ROLES_OFFICIELS[o.role], nom_complet: o.nomComplet.trim(), licence: o.licence ?? null })),
    encadrement: [...banc(dto.bancRecevant, "recevante"), ...banc(dto.bancVisiteur, "visiteuse")],
  };
}
