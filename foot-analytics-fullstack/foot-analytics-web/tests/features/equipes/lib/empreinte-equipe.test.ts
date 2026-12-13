import { describe, expect, it } from "vitest";

import {
  empreinteEquipe, equipeEquivalente, equipeParDefautDe, estEquipeDeCoupe, meilleurEquivalent, memeChampionnat, niveauEquipe, trierEquipes,
} from "@/features/equipes/lib/empreinte-equipe";
import type { Equipe } from "@/shared/lib/types";

const eq = (id: string, o: Partial<Equipe> = {}): Equipe => ({
  id, clubId: "c1", nom: id, categorie: "Seniors", division: "D2", competitionLibelle: "Seniors D2", poule: "C", saisonId: "s1", ...o,
});

describe("empreinteEquipe", () => {
  it("ne depend pas de la saison ni de l'id", () => {
    expect(empreinteEquipe(eq("a", { saisonId: "s1" }))).toBe(empreinteEquipe(eq("b", { saisonId: "s2" })));
  });
  it("distingue club, catégorie, compétition et poule ; null = chaine vide", () => {
    expect(empreinteEquipe(eq("a"))).toBe("c1|Seniors|Seniors D2|C");
    expect(empreinteEquipe(eq("a", { categorie: null, poule: undefined }))).toBe("c1||Seniors D2|");
  });
});

describe("memeChampionnat", () => {
  it("même saison + compétition + poule, quel que soit le club", () => {
    expect(memeChampionnat(eq("a"), eq("b", { clubId: "c2" }))).toBe(true);
    expect(memeChampionnat(eq("a"), eq("b", { poule: "A" }))).toBe(false);
    expect(memeChampionnat(eq("a"), eq("b", { saisonId: "s2" }))).toBe(false);
  });
});

describe("equipeEquivalente", () => {
  it("même club et même catégorie (montee/descente : compétition et poule changent)", () => {
    expect(equipeEquivalente(eq("n", { competitionLibelle: "Seniors D1", poule: "A" }), eq("o"))).toBe(true);
  });
  it("même compétition + poule suffit même si la catégorie differe", () => {
    expect(equipeEquivalente(eq("n", { categorie: null }), eq("o"))).toBe(true);
  });
  it("jamais entre clubs differents ni entre catégories et championnats differents", () => {
    expect(equipeEquivalente(eq("n", { clubId: "c2" }), eq("o"))).toBe(false);
    expect(equipeEquivalente(eq("n", { categorie: "U20", competitionLibelle: "U20 R2", poule: "B" }), eq("o"))).toBe(false);
  });
});

describe("niveauEquipe", () => {
  it("club + catégorie + division, sans la poule", () => {
    expect(niveauEquipe(eq("a"))).toBe("c1|Seniors|D2");
    expect(niveauEquipe(eq("a", { poule: "A" }))).toBe(niveauEquipe(eq("b")));
  });
  it("null si catégorie ou division manque", () => {
    expect(niveauEquipe(eq("a", { division: null }))).toBeNull();
    expect(niveauEquipe(eq("a", { categorie: undefined }))).toBeNull();
  });
});

describe("equipes de coupe : jamais « mon equipe » quand une poule existe", () => {
  const coupe = (id: string, o: Partial<Equipe> = {}) =>
    eq(id, { nom: "Seniors Coupe", division: null, poule: null, competitionLibelle: "Coupe de France Seniors Phase 2", ...o });

  it("estEquipeDeCoupe : coupe, challenge, amical, tournoi ; pas un championnat", () => {
    expect(estEquipeDeCoupe(coupe("x"))).toBe(true);
    expect(estEquipeDeCoupe(eq("y", { competitionLibelle: "Challenge de l'Est" }))).toBe(true);
    expect(estEquipeDeCoupe(eq("z", { competitionLibelle: "Matchs amicaux" }))).toBe(true);
    expect(estEquipeDeCoupe(eq("d2"))).toBe(false);
    expect(estEquipeDeCoupe(eq("u20", { competitionLibelle: "U20 Regional 2 / Unique" }))).toBe(false);
  });

  it("une coupe n'est pas l'equivalent d'une poule de la meme categorie, ni l'inverse", () => {
    expect(equipeEquivalente(coupe("c25"), eq("d26"))).toBe(false);
    expect(equipeEquivalente(eq("d25"), coupe("c26"))).toBe(false);
    expect(equipeEquivalente(coupe("c25"), coupe("c26"))).toBe(true);
  });

  it("meilleurEquivalent : la poule de meme niveau, pas la premiere equipe de la categorie", () => {
    const d2_26 = eq("d2-26", { saisonId: "s2" });
    const candidats = [coupe("c25"), eq("d5-25", { division: "D5", competitionLibelle: "Seniors D5", poule: "A" }), eq("d2-25", { poule: "A" })];
    expect(meilleurEquivalent(candidats, d2_26)?.id).toBe("d2-25");
    expect(meilleurEquivalent([coupe("c25")], d2_26)).toBeNull();
  });

  it("trierEquipes / equipeParDefautDe : championnat d'abord, coupe en dernier, ordre d'origine conserve", () => {
    const liste = [coupe("c"), eq("u20", { categorie: "U20", division: "R2" }), eq("d2")];
    expect(trierEquipes(liste).map((e) => e.id)).toEqual(["u20", "d2", "c"]);
    expect(equipeParDefautDe(liste)?.id).toBe("u20");
    expect(equipeParDefautDe([])).toBeNull();
  });
});
