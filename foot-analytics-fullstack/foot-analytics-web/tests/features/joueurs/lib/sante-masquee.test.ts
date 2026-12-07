// Donnee de sante masquee (null, hors perimetre d'equipe) : jamais lue comme 0, toujours en fin de liste.
import { describe, expect, it } from "vitest";

import { niveauFatigue, plusFatigues, lireDetailFatigue } from "@/features/joueurs/lib/fatigue";
import { trierEffectif } from "@/features/joueurs/lib/tri-effectif";
import { suggererOnze, vigilances, type JoueurTactique } from "@/features/tactique/lib/composition";
import type { Joueur } from "@/shared/lib/types";

const j = (nom: string, extra: Partial<Joueur> = {}): Joueur => ({
  id: nom, nom, prenom: "X", clubId: "c", matchs: 0, titularisations: 0, minutes: 0, cartonsJaunes: 0, cartonsRouges: 0, ...extra,
});
const noms = (l: Joueur[]) => l.map((x) => x.nom);

describe("tri de l'effectif avec des donnees de sante masquees", () => {
  const effectif = [
    j("MASQUE1", { scoreFatigue: null }),
    j("ZERO", { scoreFatigue: 0 }),
    j("HAUT", { scoreFatigue: 80 }),
    j("MASQUE2", { scoreFatigue: null }),
    j("MOYEN", { scoreFatigue: 40 }),
  ];

  it("fatigue decroissante : les valeurs masquees passent apres un score reel de 0", () => {
    expect(noms(trierEffectif(effectif, "fatigue", "desc"))).toEqual(["HAUT", "MOYEN", "ZERO", "MASQUE1", "MASQUE2"]);
  });

  it("fatigue croissante : un score 0 reste devant, les valeurs masquees restent en fin de liste", () => {
    expect(noms(trierEffectif(effectif, "fatigue", "asc"))).toEqual(["ZERO", "MOYEN", "HAUT", "MASQUE1", "MASQUE2"]);
  });

  it("un effectif entierement masque ne plante pas et garde tous les joueurs", () => {
    const l = [j("B", { scoreFatigue: null }), j("A", { scoreFatigue: null })];
    expect(trierEffectif(l, "fatigue", "desc")).toHaveLength(2);
    expect(trierEffectif(l, "fatigue", "asc")).toHaveLength(2);
  });
});

describe("assistants de fatigue avec null", () => {
  it("niveauFatigue(null) n'est pas le niveau d'un score de 0", () => {
    expect(niveauFatigue(null)).toBeNull();
    expect(niveauFatigue(0)).not.toBeNull();
  });

  it("lireDetailFatigue accepte null", () => {
    expect(lireDetailFatigue(null)).toBeNull();
  });

  it("plusFatigues ignore les joueurs masques sans les compter comme 0", () => {
    const l = [{ n: "m", scoreFatigue: null }, { n: "z", scoreFatigue: 0 }, { n: "h", scoreFatigue: 70 }];
    expect(plusFatigues(l, 5).map((x) => x.n)).not.toContain("m");
    expect(plusFatigues(l, 1).map((x) => x.n)).toEqual(["h"]);
  });
});

describe("composition avec une fatigue masquee", () => {
  let n = 0;
  const joueur = (poste: string, extra: Partial<JoueurTactique> = {}): JoueurTactique => ({
    id: `s${++n}`, nom: `NOM${n}`, prenom: "Jo", poste, statutMutation: "Pas mutation",
    matchs: 10, titularisations: 10, minutes: 900, noteMoyenne: 6, scoreFatigue: 40, ...extra,
  });

  // Deux defenseurs centraux de meme niveau sportif, le seul ecart est la fatigue. Le onze a un seul gardien et deux DC.
  const titulairesDC = (joueurs: JoueurTactique[]) => {
    const r = suggererOnze({ formation: "4-4-2", joueurs: [joueur("GB"), ...joueurs] });
    return r.titulaires.filter((id): id is string => !!id && joueurs.some((x) => x.id === id));
  };

  it("suggestion : une fatigue masquee se comporte comme un joueur frais, le temps de jeu departage", () => {
    const masque = joueur("DC", { scoreFatigue: null, titularisations: 10 });
    const frais = joueur("DC", { scoreFatigue: 20, titularisations: 9 });
    expect(titulairesDC([masque, frais])).toEqual([masque.id, frais.id]);
    expect(titulairesDC([frais, masque])).toEqual([masque.id, frais.id]);
    // Et inversement : un frais un peu plus utilise passe devant le masque (aucun bonus ni malus lie au masquage).
    const frais2 = { ...frais, titularisations: 11 };
    expect(titulairesDC([masque, frais2])).toEqual([frais2.id, masque.id]);
  });

  it("suggestion : une fatigue masquee n'est pas demotee derriere un joueur a fatigue moderee (60) ni en surcharge (90)", () => {
    const masque = joueur("DC", { scoreFatigue: null });
    const moderee = joueur("DC", { scoreFatigue: 60 });
    const surcharge = joueur("DC", { scoreFatigue: 90 });
    expect(titulairesDC([moderee, surcharge, masque])[0]).toBe(masque.id);
    expect(titulairesDC([surcharge, moderee, masque])[0]).toBe(masque.id);
    expect(titulairesDC([moderee, masque]).indexOf(masque.id)).toBe(0);
  });

  it("suggestion : fatigue masquee (null) et fatigue absente (undefined) donnent le meme onze", () => {
    const base = Array.from({ length: 6 }, (_, i) => joueur("DC", { titularisations: 10 - i }));
    const avecNull = base.map((x, i) => (i % 2 ? { ...x, scoreFatigue: null } : x));
    const avecAbsent = base.map((x, i) => (i % 2 ? { ...x, scoreFatigue: undefined } : x));
    expect(titulairesDC(avecNull)).toEqual(titulairesDC(avecAbsent));
  });

  it("vigilances : un joueur dont la fatigue est masquee ne declenche aucune alerte de surcharge", () => {
    const joueurs = [joueur("GB", { scoreFatigue: null }), joueur("DC", { scoreFatigue: null }), joueur("AT", { scoreFatigue: null })];
    const v = vigilances({ formation: "4-4-2", titulaires: joueurs.map((x) => x.id), remplacants: [], joueurs });
    expect(v.some((x) => /surcharge/.test(x.texte))).toBe(false);
  });
});
