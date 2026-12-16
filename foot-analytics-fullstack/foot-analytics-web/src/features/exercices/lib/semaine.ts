// src/features/exercices/lib/semaine.ts
//
// Le calcul de la semaine d'entrainement : dates de la semaine (du lundi au dimanche), deroule horaire d'une seance (heure de
// debut de chaque exercice, temps libre ou depasse), charge, intensite, matiere par theme, materiel a sortir. Fonctions pures.

import type { components } from "@/shared/lib/api-schema";

import type { Exercice, FamilleThemes } from "./exercice-types";
import { compterMateriel, fusionnerExtras, fusionnerMateriel, type CompteMateriel } from "./materiel";
import { niveauIntensite, type NiveauIntensite } from "./niveaux";

export type SeancePlanifiee = components["schemas"]["SeancePlanifieeDto"];

export const JOURS_COURTS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] as const;
export const JOURS_LONGS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const;
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const ajouterJours = (dateIso: string, n: number) => { const d = utc(dateIso); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

/** Le lundi de la semaine qui contient cette date (AAAA-MM-JJ). */
export function lundiDe(dateIso: string): string {
  const jour = (utc(dateIso).getUTCDay() + 6) % 7; // 0 = lundi
  return ajouterJours(dateIso, -jour);
}

/** Les sept dates de la semaine, du lundi au dimanche. */
export function joursDeLaSemaine(lundi: string): string[] {
  return Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
}

export const semaineSuivante = (lundi: string, n = 1) => ajouterJours(lundi, 7 * n);

/** Une date lue dans l'URL : valide, ou la semaine d'aujourd'hui. */
export function lundiDemande(param: string | null | undefined, aujourdhui: string): string {
  const ok = !!param && /^\d{4}-\d{2}-\d{2}$/.test(param) && iso(utc(param)) === param;
  return lundiDe(ok ? param! : aujourdhui);
}

/** "15 au 21 décembre" ; "28 décembre au 3 janvier" quand la semaine enjambe deux mois. */
export function libelleSemaine(lundi: string): string {
  const a = utc(lundi), b = utc(ajouterJours(lundi, 6));
  const jour = (d: Date) => d.getUTCDate();
  const mois = (d: Date) => MOIS[d.getUTCMonth()];
  return a.getUTCMonth() === b.getUTCMonth() ? `${jour(a)} au ${jour(b)} ${mois(b)}` : `${jour(a)} ${mois(a)} au ${jour(b)} ${mois(b)}`;
}

export const numeroDuJour = (dateIso: string): number => utc(dateIso).getUTCDate();

export const enMinutes = (heure: string): number => { const [h, m] = heure.split(":").map(Number); return h * 60 + m; };
export function heureDe(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export interface EtapeSeance {
  index: number;
  exerciceId: string;
  /** L'exercice, absent de la bibliotheque (supprime depuis) : la ligne reste, grisee. */
  exercice: Exercice | null;
  debut: string;
  fin: string;
}

export interface ResumeSeance {
  etapes: EtapeSeance[];
  fin: string;
  dureeExercices: number;
  /** Minutes libres (positif) ou de depassement (negatif) par rapport a la duree prevue. */
  reste: number;
  charge: number;
  intensiteMax: NiveauIntensite | null;
  familles: FamilleThemes[];
  materiel: CompteMateriel;
  extras: string[];
}

export function resumerSeance(s: Pick<SeancePlanifiee, "heure" | "dureePrevueMin" | "blocs" | "simultane">, exercices: ReadonlyMap<string, Exercice>, familles: readonly FamilleThemes[]): ResumeSeance {
  const familleDe = new Map(familles.flatMap((f) => f.sousThemes.map((t) => [t.id, f] as const)));
  let curseur = enMinutes(s.heure);
  const etapes: EtapeSeance[] = s.blocs.map((b, index) => {
    const exercice = exercices.get(b.exerciceId) ?? null;
    const debut = curseur;
    curseur += exercice?.dureeMin ?? 0;
    return { index, exerciceId: b.exerciceId, exercice, debut: heureDe(debut), fin: heureDe(curseur) };
  });
  const presents = etapes.flatMap((e) => (e.exercice ? [e.exercice] : []));
  const dureeExercices = presents.reduce((t, e) => t + e.dureeMin, 0);
  const rpeMax = presents.reduce((m, e) => Math.max(m, e.rpe), 0);
  const fams: FamilleThemes[] = [];
  for (const e of presents) for (const t of e.themes) { const f = familleDe.get(t); if (f && !fams.includes(f)) fams.push(f); }
  return {
    etapes,
    fin: heureDe(enMinutes(s.heure) + s.dureePrevueMin),
    dureeExercices,
    reste: s.dureePrevueMin - dureeExercices,
    charge: presents.reduce((t, e) => t + e.dureeMin * e.rpe, 0),
    intensiteMax: rpeMax ? niveauIntensite(rpeMax) : null,
    familles: fams,
    materiel: fusionnerMateriel(presents.map((e) => compterMateriel(e.schema)), s.simultane),
    extras: fusionnerExtras(presents.map((e) => e.materielManuel)),
  };
}

/** "1 h 30" ou "45 min". */
export function dureeTexte(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}
