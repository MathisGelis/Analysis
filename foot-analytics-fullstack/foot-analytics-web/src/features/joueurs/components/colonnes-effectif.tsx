// src/features/joueurs/components/colonnes-effectif.tsx
//
// Catalogue des colonnes de l'effectif : chaque vue (voir lib/vues-effectif.ts) en pioche une liste.
// `masque` = classes responsive appliquees dans la vue « Général » seulement (les autres vues montrent tout).

import type { ReactNode } from "react";

import type { Joueur } from "@/shared/lib/types";
import { Cartons } from "@/shared/ui/FaitsMatch";
import { decimal } from "@/features/analyse/lib/tendances-format";
import { classeBadgeMutation } from "@/features/tactique/lib/mutations";
import type { CleTri } from "@/features/joueurs/lib/tri-effectif";
import { ageAu, etatJoueur, parMatch, type BlessureEffectif } from "@/features/joueurs/lib/vues-effectif";

import { FatigueBar } from "./FatigueBar";
import { Stepper } from "./Stepper";

export interface Colonne {
  label: ReactNode;
  titre?: string;
  cle?: CleTri;
  align?: string;
  classe?: string;
  masque?: string;
  cell: (j: Joueur, ctx: ContexteCellule) => ReactNode;
}

export interface ContexteCellule {
  patchStat: (id: string, patch: { buts?: number; passesDecisives?: number }) => void;
  /** Blessures du club ; null tant qu'elles ne sont pas lues (elles ne le sont que pour la vue médicale). */
  blessures: BlessureEffectif[] | null;
}

const vide = <span className="text-faint">—</span>;
const nombre = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? vide : decimal(n, d));

export const COLONNES: Record<string, Colonne> = {
  poste: { label: "Poste", cle: "poste", classe: "text-muted", cell: (j) => j.poste ?? vide },
  matchs: { label: "Mat.", titre: "Matchs joués", cle: "matchs", align: "text-right", classe: "tabular-nums", cell: (j) => j.matchs },
  titularisations: { label: "Titu", titre: "Titularisations", cle: "titularisations", align: "text-right", classe: "tabular-nums",
    masque: "hidden min-[1100px]:table-cell", cell: (j) => j.titularisations },
  minutes: { label: "Min.", titre: "Minutes jouées", cle: "minutes", align: "text-right", classe: "tabular-nums", masque: "hidden min-[1280px]:table-cell", cell: (j) => j.minutes },
  minParMatch: { label: "Min/m", titre: "Minutes par match", align: "text-right", classe: "tabular-nums",
    cell: (j) => nombre(parMatch(j.minutes, j.matchs), 0) },
  note: { label: "Note", cle: "note", align: "text-right", classe: "tabular-nums", masque: "hidden min-[1440px]:table-cell",
    cell: (j) => nombre(j.noteMoyenne, 1) },
  fatigue: { label: "Fatigue", cle: "fatigue", masque: "hidden lg:table-cell", cell: (j) => <FatigueBar score={j.scoreFatigue} detail={j.fatigueDetail} /> },
  buts: { label: "Buts", cle: "buts", align: "text-right", masque: "max-sm:hidden",
    cell: (j, { patchStat }) => <Stepper value={j.buts ?? 0} onChange={(v) => patchStat(j.id, { buts: v })} /> },
  passes: { label: "P. déc.", titre: "Passes décisives", cle: "passes", align: "text-right", masque: "max-sm:hidden",
    cell: (j, { patchStat }) => <Stepper value={j.passesDecisives ?? 0} onChange={(v) => patchStat(j.id, { passesDecisives: v })} /> },
  butsParMatch: { label: "B/m", titre: "Buts par match", align: "text-right", classe: "tabular-nums", cell: (j) => nombre(parMatch(j.buts, j.matchs), 2) },
  contributions: { label: "B+PD", titre: "Buts + passes décisives", align: "text-right", classe: "tabular-nums font-semibold",
    cell: (j) => (j.buts ?? 0) + (j.passesDecisives ?? 0) },
  cartons: { label: "Cartons", cle: "discipline", cell: (j) => <Cartons jaunes={j.cartonsJaunes} rouges={j.cartonsRouges} /> },
  etat: { label: "État", cell: (j, { blessures }) => {
    if (!blessures) return vide;
    const etat = etatJoueur(j, blessures);
    return <span className={etat.disponible ? "text-muted" : "text-danger"}>{etat.libelle}</span>;
  } },
  jaunesParMatch: { label: "CJ/m", titre: "Cartons jaunes par match", align: "text-right", classe: "tabular-nums", cell: (j) => nombre(parMatch(j.cartonsJaunes, j.matchs), 2) },
  scoreDiscipline: { label: "Disc.", titre: "Score de discipline (100 = irréprochable)", cle: "scoreDiscipline", align: "text-right", classe: "tabular-nums",
    cell: (j) => nombre(j.scoreDiscipline, 0) },
  profilDiscipline: { label: "Profil", titre: "Profil de discipline (d'après les motifs de cartons)",
    cell: (j) => j.typeDiscipline ? <span className="badge badge-danger !px-1.5 !py-0 text-[10px]!">{j.typeDiscipline}</span> : vide },
  acwr: { label: "ACWR", titre: "Ratio de charge aiguë / chronique (0,8 – 1,3 = zone saine)", cle: "acwr", align: "text-right", classe: "tabular-nums",
    cell: (j) => nombre(j.acwr, 2) },
  charge7: { label: "Ch. 7j", titre: "Charge des 7 derniers jours", cle: "charge7", align: "text-right", classe: "tabular-nums", cell: (j) => nombre(j.chargeAcute7j, 0) },
  charge28: { label: "Ch. 28j", titre: "Charge moyenne sur 28 jours", cle: "charge28", align: "text-right", classe: "tabular-nums", cell: (j) => nombre(j.chargeChronic28j, 0) },
  blessures: { label: "Bless.", titre: "Blessures passées", cle: "blessures", align: "text-right", classe: "tabular-nums", cell: (j) => j.blessuresAnt || "" },
  statut: { label: "Statut", cle: "statut", masque: "hidden min-[1440px]:table-cell",
    cell: (j) => <span className={`badge ${classeBadgeMutation(j.statutMutation)}`}>{j.statutMutation}</span> },
  age: { label: "Âge", cle: "age", align: "text-right", classe: "tabular-nums", cell: (j) => nombre(ageAu(j.dateNaissance, new Date())) },
  taille: { label: "Taille", cle: "taille", align: "text-right", classe: "tabular-nums", cell: (j) => (j.tailleCm ? `${j.tailleCm} cm` : vide) },
  poids: { label: "Poids", cle: "poids", align: "text-right", classe: "tabular-nums", cell: (j) => (j.poidsKg ? `${j.poidsKg} kg` : vide) },
  pied: { label: "Pied", titre: "Pied fort", cell: (j) => j.piedFort ?? vide },
};
