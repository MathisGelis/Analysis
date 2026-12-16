import { describe, expect, it } from "vitest";

import type { Exercice, FamilleThemes } from "@/features/exercices/lib/exercice-types";
import { dureeTexte, enMinutes, heureDe, joursDeLaSemaine, libelleSemaine, lundiDe, lundiDemande, resumerSeance, semaineSuivante } from "@/features/exercices/lib/semaine";

const familles: FamilleThemes[] = [
  { id: "offensif", nom: "Organisation offensive", sousThemes: [{ id: "finition", nom: "Finition" }, { id: "centres", nom: "Centres" }] },
  { id: "arretes", nom: "Phases arrêtées", sousThemes: [{ id: "corner-def", nom: "Corners défensifs" }] },
];

const ex = (id: string, extra: Partial<Exercice> = {}): Exercice => ({
  id, clubId: null, auteurId: null, auteurNom: null, exemple: true, modifiable: false, nom: id, themes: ["finition"], categories: ["Seniors"],
  dureeMin: 15, nbJoueurs: 10, rpe: 6, terrain: null, objectif: null, consignes: null, variantes: null, pointsAttention: null,
  schema: [], materielManuel: [], creeLe: "", modifieLe: "", ...extra,
});

describe("dates de la semaine", () => {
  it("le lundi de n'importe quel jour de la semaine, dimanche compris", () => {
    expect(lundiDe("2026-12-14")).toBe("2026-12-14"); // lundi
    expect(lundiDe("2026-12-17")).toBe("2026-12-14");
    expect(lundiDe("2026-12-20")).toBe("2026-12-14"); // dimanche : reste dans la meme semaine
    expect(lundiDe("2026-12-21")).toBe("2026-12-21");
  });

  it("les sept jours, y compris a cheval sur deux mois et deux annees", () => {
    expect(joursDeLaSemaine("2026-12-28")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });

  it("semaine precedente et suivante", () => {
    expect(semaineSuivante("2026-12-14")).toBe("2026-12-21");
    expect(semaineSuivante("2026-12-14", -1)).toBe("2026-12-07");
  });

  it("la semaine de l'URL si elle est valide, sinon celle d'aujourd'hui", () => {
    expect(lundiDemande("2026-12-17", "2026-01-05")).toBe("2026-12-14");
    expect(lundiDemande(undefined, "2026-12-17")).toBe("2026-12-14");
    expect(lundiDemande("n'importe quoi", "2026-12-17")).toBe("2026-12-14");
    expect(lundiDemande("2026-02-30", "2026-12-17")).toBe("2026-12-14");
  });

  it("libelle lisible, avec ou sans changement de mois", () => {
    expect(libelleSemaine("2026-12-14")).toBe("14 au 20 décembre");
    expect(libelleSemaine("2026-12-28")).toBe("28 décembre au 3 janvier");
  });
});

describe("heures", () => {
  it("convertit et reboucle apres minuit", () => {
    expect(enMinutes("19:30")).toBe(1170);
    expect(heureDe(1170)).toBe("19:30");
    expect(heureDe(23 * 60 + 50 + 20)).toBe("00:10");
  });
  it("durees en toutes lettres", () => {
    expect(dureeTexte(45)).toBe("45 min");
    expect(dureeTexte(90)).toBe("1 h 30");
    expect(dureeTexte(125)).toBe("2 h 05");
  });
});

describe("resumerSeance", () => {
  const e1 = ex("echauffement", { dureeMin: 10, rpe: 3, themes: ["finition"], schema: [{ t: "plot", x: 1, y: 1 }, { t: "plot", x: 2, y: 2 }], materielManuel: ["Chronomètre"] });
  const e2 = ex("jeu", { dureeMin: 15, rpe: 7, themes: ["corner-def", "centres"], schema: [{ t: "plot", x: 1, y: 1 }, { t: "ballon", x: 3, y: 3 }, { t: "joueur", x: 5, y: 5, couleur: "bleu" }] });
  const exercices = new Map([e1, e2].map((e) => [e.id, e]));
  const base = { heure: "19:30", dureePrevueMin: 90, blocs: [{ exerciceId: "echauffement" }, { exerciceId: "jeu" }], simultane: false };

  it("donne l'heure de debut et de fin de chaque exercice, et la fin de la seance", () => {
    const r = resumerSeance(base, exercices, familles);
    expect(r.etapes.map((e) => [e.debut, e.fin])).toEqual([["19:30", "19:40"], ["19:40", "19:55"]]);
    expect(r.fin).toBe("21:00");
    expect(r.dureeExercices).toBe(25);
    expect(r.reste).toBe(65);
  });

  it("calcule la charge, l'intensite la plus forte et les familles de themes dans l'ordre", () => {
    const r = resumerSeance(base, exercices, familles);
    expect(r.charge).toBe(10 * 3 + 15 * 7);
    expect(r.intensiteMax?.libelle).toBe("Intense");
    expect(r.familles.map((f) => f.id)).toEqual(["offensif", "arretes"]);
  });

  it("le materiel : le maximum de chaque piece si les ateliers se suivent, la somme sinon", () => {
    expect(resumerSeance(base, exercices, familles).materiel).toEqual({ plot: 2, ballon: 1, "chasuble:bleu": 1 });
    expect(resumerSeance({ ...base, simultane: true }, exercices, familles).materiel).toEqual({ plot: 3, ballon: 1, "chasuble:bleu": 1 });
    expect(resumerSeance(base, exercices, familles).extras).toEqual(["Chronomètre"]);
  });

  it("signale un programme qui depasse la seance (reste negatif)", () => {
    expect(resumerSeance({ ...base, dureePrevueMin: 20 }, exercices, familles).reste).toBe(-5);
  });

  it("un exercice supprime de la bibliotheque garde sa ligne mais ne compte pour rien", () => {
    const r = resumerSeance({ ...base, blocs: [{ exerciceId: "disparu" }, { exerciceId: "jeu" }] }, exercices, familles);
    expect(r.etapes[0].exercice).toBeNull();
    expect(r.dureeExercices).toBe(15);
    expect(r.etapes[1].debut).toBe("19:30");
  });

  it("une seance vide", () => {
    const r = resumerSeance({ ...base, blocs: [] }, exercices, familles);
    expect(r).toMatchObject({ etapes: [], dureeExercices: 0, reste: 90, charge: 0, intensiteMax: null, familles: [], materiel: {}, extras: [] });
  });
});
