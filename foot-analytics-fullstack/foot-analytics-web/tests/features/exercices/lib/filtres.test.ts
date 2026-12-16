import { describe, expect, it } from "vitest";

import type { Exercice, FamilleThemes } from "@/features/exercices/lib/exercice-types";
import { basculer, basculerFamille, correspond, FILTRES_VIDES, filtresActifs, nomsDesThemes, resumeCategories, type Filtres } from "@/features/exercices/lib/filtres";

const familles: FamilleThemes[] = [
  { id: "offensif", nom: "Organisation offensive", sousThemes: [{ id: "centres", nom: "Centres et finition" }, { id: "largeur", nom: "Jeu sur les côtés" }] },
  { id: "arretes", nom: "Phases arrêtées", sousThemes: [{ id: "corner-def", nom: "Corners défensifs" }] },
];
const noms = nomsDesThemes(familles);

const ex = (extra: Partial<Exercice>): Exercice => ({
  id: "x", clubId: null, auteurId: null, auteurNom: null, exemple: true, modifiable: false, nom: "Exercice", themes: ["centres"], categories: ["Seniors"],
  dureeMin: 10, nbJoueurs: 10, rpe: 5, terrain: "Demi-terrain", objectif: null, consignes: null, variantes: null, pointsAttention: null,
  schema: [], materielManuel: [], creeLe: "", modifieLe: "", ...extra,
});
const filtres = (f: Partial<Filtres>): Filtres => ({ ...FILTRES_VIDES, ...f });

describe("basculer", () => {
  it("ajoute puis retire, sans modifier l'ensemble d'origine", () => {
    const base = new Set(["a"]);
    const avec = basculer(base, "b");
    expect([...avec]).toEqual(["a", "b"]);
    expect([...base]).toEqual(["a"]);
    expect([...basculer(avec, "a")]).toEqual(["b"]);
  });

  it("coche une famille entiere, puis la decoche quand tout est deja coche", () => {
    const coche = basculerFamille(new Set(["corner-def"]), familles[0]);
    expect([...coche].sort()).toEqual(["centres", "corner-def", "largeur"]);
    expect([...basculerFamille(coche, familles[0])]).toEqual(["corner-def"]);
    // Une famille a moitie cochee se complete.
    expect([...basculerFamille(new Set(["centres"]), familles[0])].sort()).toEqual(["centres", "largeur"]);
  });
});

describe("correspond", () => {
  const e = ex({ nom: "Défense sur coups de pied arrêtés", themes: ["corner-def"], categories: ["U16-U17", "Seniors"], schema: [{ t: "but", x: 1, y: 1, angle: 0 }], materielManuel: ["Chronomètre"] });

  it("sans filtre, tout passe", () => {
    expect(correspond(e, FILTRES_VIDES, noms)).toBe(true);
    expect(filtresActifs(FILTRES_VIDES)).toBe(false);
  });

  it("une seule des categories cochees suffit", () => {
    expect(correspond(e, filtres({ categories: new Set(["U16-U17", "U8-U9"]) }), noms)).toBe(true);
    expect(correspond(e, filtres({ categories: new Set(["U8-U9"]) }), noms)).toBe(false);
  });

  it("un seul des themes coches suffit", () => {
    expect(correspond(e, filtres({ themes: new Set(["centres", "corner-def"]) }), noms)).toBe(true);
    expect(correspond(e, filtres({ themes: new Set(["centres"]) }), noms)).toBe(false);
  });

  it("categories ET themes se combinent", () => {
    expect(correspond(e, filtres({ categories: new Set(["Seniors"]), themes: new Set(["corner-def"]) }), noms)).toBe(true);
    expect(correspond(e, filtres({ categories: new Set(["U8-U9"]), themes: new Set(["corner-def"]) }), noms)).toBe(false);
  });

  it("la recherche ignore les accents et la casse, et couvre le nom, les themes et le materiel", () => {
    expect(correspond(e, filtres({ recherche: "DEFENSE" }), noms)).toBe(true);
    expect(correspond(e, filtres({ recherche: "corners defensifs" }), noms)).toBe(true);
    expect(correspond(e, filtres({ recherche: "chronometre" }), noms)).toBe(true);
    expect(correspond(e, filtres({ recherche: "1 but" }), noms)).toBe(true);
    expect(correspond(e, filtres({ recherche: "penalty" }), noms)).toBe(false);
    expect(filtresActifs(filtres({ recherche: "  " }))).toBe(false);
  });
});

describe("resumeCategories", () => {
  it("resume une plage, liste une ou deux categories", () => {
    expect(resumeCategories(["Seniors"])).toBe("Seniors");
    expect(resumeCategories(["U16-U17", "Seniors"])).toBe("U16-U17 · Seniors");
    expect(resumeCategories(["U14-U15", "U16-U17", "U18-U19", "Seniors"])).toBe("U14-U15 à Seniors");
  });
});
