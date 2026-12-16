import { describe, expect, it } from "vitest";

import { constatsDuMatch, exercicesPourConstat, type ConstatMatch } from "@/features/exercices/lib/constats-match";
import type { Exercice } from "@/features/exercices/lib/exercice-types";
import type { RapportPrematch } from "@/features/prematch/lib/prematch-types";

const ex = (id: string, themes: string[], extra: Partial<Exercice> = {}): Exercice => ({
  id, clubId: null, auteurId: null, auteurNom: null, exemple: true, modifiable: false, nom: id, themes, categories: ["Seniors"],
  dureeMin: 15, nbJoueurs: 10, rpe: 6, terrain: null, objectif: null, consignes: null, variantes: null, pointsAttention: null,
  schema: [], materielManuel: [], creeLe: "", modifieLe: "", ...extra,
});

const rapport = (extra: { insights?: { id: string; titre: string; detail: string; importance: 1 | 2 | 3 }[]; defense?: string; attaque?: string } = {}) =>
  ({
    adversaire: { clubNom: "Corbas" },
    monEquipe: { defense: extra.defense ?? "stable", attaque: extra.attaque ?? "stable", bpm: 1.4, bcm: 2.1 },
    analyse: { insights: (extra.insights ?? []).map((i) => ({ ton: "neutre", categorie: "forme", ...i })) },
  }) as unknown as RapportPrematch;

describe("constatsDuMatch", () => {
  it("sans rapport, aucun constat", () => {
    expect(constatsDuMatch(null)).toEqual([]);
  });

  it("une adversaire fragile derriere se punit par les transitions et la finition", () => {
    const c = constatsDuMatch(rapport({ insights: [{ id: "defense-baisse", titre: "La défense se fragilise", detail: "2,3 buts encaissés par match.", importance: 2 }] }));
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ source: "adversaire", titre: "Corbas : la défense se fragilise" });
    expect(c[0].themes).toEqual(expect.arrayContaining(["tr-da", "contre-attaque", "finition"]));
    expect(c[0].detail).toContain("2,3 buts encaissés par match.");
  });

  it("une adversaire en forme offensive se contient par le bloc et les duels", () => {
    const c = constatsDuMatch(rapport({ insights: [{ id: "attaque-hausse", titre: "L'attaque se libère", detail: "x", importance: 2 }] }));
    expect(c[0].themes).toEqual(expect.arrayContaining(["bloc", "1v1-def"]));
  });

  it("ignore les constats sans exercice a leur opposer, et ne repete pas la meme reponse", () => {
    const c = constatsDuMatch(rapport({ insights: [
      { id: "lieux-ecart", titre: "Bien plus fort à domicile", detail: "x", importance: 2 },
      { id: "attaque-hausse", titre: "L'attaque se libère", detail: "x", importance: 2 },
      { id: "forme-hausse", titre: "Dynamique en hausse", detail: "x", importance: 3 },
    ] }));
    expect(c.map((x) => x.id)).toEqual(["adv-forme-hausse"]); // le plus important, l'autre donne la meme reponse
  });

  it("ajoute nos propres tendances a la baisse", () => {
    const c = constatsDuMatch(rapport({ defense: "baisse", attaque: "baisse" }));
    expect(c.map((x) => [x.id, x.source])).toEqual([["nous-defense", "nous"], ["nous-attaque", "nous"]]);
    expect(c[0].detail).toContain("2,1");
  });

  it("au plus le nombre demande", () => {
    expect(constatsDuMatch(rapport({ defense: "baisse", attaque: "baisse" }), 1)).toHaveLength(1);
  });
});

describe("exercicesPourConstat", () => {
  const constat: ConstatMatch = { id: "c", source: "adversaire", titre: "t", detail: "d", themes: ["finition", "pressing", "tr-da"] };
  const exercices = [
    ex("deux-themes", ["finition", "pressing"]),
    ex("un-theme", ["tr-da"]),
    ex("trois-themes-club", ["finition", "pressing", "tr-da"], { exemple: false, clubId: "club" }),
    ex("hors-sujet", ["jonglerie"]),
    ex("un-theme-bis", ["finition"]),
  ];

  it("classe par nombre de themes en commun et ecarte le hors-sujet", () => {
    expect(exercicesPourConstat(constat, exercices).map((e) => e.id)).toEqual(["trois-themes-club", "deux-themes", "un-theme"]);
  });

  it("au plus n exercices, a egalite l'exercice du club passe avant l'exemple", () => {
    expect(exercicesPourConstat(constat, exercices, 1).map((e) => e.id)).toEqual(["trois-themes-club"]);
    const egalite = [ex("exemple", ["finition"]), ex("du-club", ["finition"], { exemple: false, clubId: "club" })];
    expect(exercicesPourConstat(constat, egalite).map((e) => e.id)).toEqual(["du-club", "exemple"]);
  });
});
