import { describe, expect, it } from "vitest";

import { selectionValide } from "@/features/equipes/lib/selection-equipe";
import type { Equipe, Saison } from "@/shared/lib/types";

const saison = (id: string, anneeDebut: number, actif = false): Saison => ({ id, nom: id, anneeDebut, actif });
const eq = (id: string, saisonId: string | null, categorie = "Seniors", poule: string | null = null): Equipe =>
  ({ id, clubId: "c", nom: id, saisonId, categorie, poule, competitionLibelle: "D2" });

const saisons = [saison("s24", 2024), saison("s25", 2025), saison("s26", 2026, true)];
const equipes = [eq("sen24", "s24"), eq("u20-25", "s25", "U20"), eq("sen25", "s25"), eq("sen26", "s26", "Seniors", "A")];

describe("selectionValide", () => {
  it("cookies coherents : rien a corriger", () => {
    expect(selectionValide({ equipes, saisons, equipeId: "sen25", saisonId: "s25" }))
      .toEqual({ equipe: equipes[2], saisonId: "s25", corrigee: false });
  });

  it("équipe du cookie SUPPRIMÉE (fusionnee avec la vraie poule) : jamais vide, retombe sur la saison choisie", () => {
    const r = selectionValide({ equipes, saisons, equipeId: "provisoire-poule-C", saisonId: "s26" });
    expect(r.equipe?.id).toBe("sen26");
    expect(r).toMatchObject({ saisonId: "s26", corrigee: true });
  });

  it("équipe supprimée : garde la catégorie quand c'est possible (l'equivalent d'abord)", () => {
    // Pas d'equipe supprimee connue ici : on prend la premiere de la saison.
    expect(selectionValide({ equipes, saisons, equipeId: "fantome", saisonId: "s25" }).equipe?.id).toBe("u20-25");
  });

  it("équipe d'une autre saison que celle choisie : son equivalent sur la saison choisie", () => {
    const r = selectionValide({ equipes, saisons, equipeId: "sen25", saisonId: "s26" });
    expect(r).toMatchObject({ equipe: { id: "sen26" }, saisonId: "s26", corrigee: true });
    const u20 = selectionValide({ equipes, saisons, equipeId: "u20-25", saisonId: "s24" });
    expect(u20.equipe?.id).toBe("sen24");   // pas d'U20 en 24-25 : premiere equipe de la saison
  });

  it("saison choisie SANS équipe pour le club : garde l'équipe et sa saison plutôt que du vide", () => {
    const sansEquipe = [...saisons, saison("s27", 2027)];
    const r = selectionValide({ equipes, saisons: sansEquipe, equipeId: "sen26", saisonId: "s27" });
    expect(r).toMatchObject({ equipe: { id: "sen26" }, saisonId: "s26", corrigee: true });
  });

  it("aucun cookie : première équipe de la saison active", () => {
    expect(selectionValide({ equipes, saisons })).toMatchObject({ equipe: { id: "sen26" }, saisonId: "s26", corrigee: true });
  });

  it("saison active sans équipe : la saison la plus récente qui en a", () => {
    const r = selectionValide({ equipes: equipes.filter((e) => e.saisonId !== "s26"), saisons });
    expect(r).toMatchObject({ equipe: { id: "u20-25" }, saisonId: "s25" });
  });

  it("saison du cookie inconnue (supprimée) : ignoree", () => {
    const r = selectionValide({ equipes, saisons, equipeId: "sen25", saisonId: "supprimee" });
    expect(r).toMatchObject({ equipe: { id: "sen25" }, saisonId: "s25", corrigee: true });
  });

  it("équipes sans saison : n'importe quelle équipe du club", () => {
    const r = selectionValide({ equipes: [eq("x", null)], saisons: [] });
    expect(r.equipe?.id).toBe("x");
  });

  it("club sans aucune équipe : la seule situation ou la selection est vide", () => {
    expect(selectionValide({ equipes: [], saisons, equipeId: "sen25", saisonId: "s25" }))
      .toEqual({ equipe: null, saisonId: "s25", corrigee: true });
  });
});

describe("selectionValide : equipes de coupe parmi les equipes du club", () => {
  const coupe = (id: string, saisonId: string): Equipe =>
    ({ id, clubId: "c", nom: "Seniors Coupe", saisonId, categorie: "Seniors", division: null, poule: null, competitionLibelle: "Coupe de France Seniors" });
  const poule = (id: string, saisonId: string, p: string): Equipe =>
    ({ id, clubId: "c", nom: "Seniors D2", saisonId, categorie: "Seniors", division: "D2", poule: p, competitionLibelle: "Seniors D2 / Phase Unique" });
  // La coupe est listee AVANT la poule (ordre alphabetique de l'API : "Seniors Coupe" < "Seniors D2").
  const club = [coupe("c24", "s24"), poule("d24", "s24", "C"), coupe("c25", "s25"), poule("d25", "s25", "A"), coupe("c26", "s26"), poule("d26", "s26", "C")];

  it("changer de saison depuis la poule retombe sur la poule, pas sur la coupe de la meme categorie", () => {
    expect(selectionValide({ equipes: club, saisons, equipeId: "d26", saisonId: "s25" }).equipe?.id).toBe("d25");
    expect(selectionValide({ equipes: club, saisons, equipeId: "d25", saisonId: "s24" }).equipe?.id).toBe("d24");
    expect(selectionValide({ equipes: club, saisons, equipeId: "d24", saisonId: "s26" }).equipe?.id).toBe("d26");
  });

  it("depuis une coupe on reste sur la coupe de la saison choisie", () => {
    expect(selectionValide({ equipes: club, saisons, equipeId: "c26", saisonId: "s25" }).equipe?.id).toBe("c25");
  });

  it("sans equivalent (ou sans cookie d'equipe), l'equipe par defaut est une poule, jamais la coupe", () => {
    expect(selectionValide({ equipes: club, saisons, equipeId: null, saisonId: "s25" }).equipe?.id).toBe("d25");
    expect(selectionValide({ equipes: club, saisons, equipeId: null, saisonId: null }).equipe?.id).toBe("d26"); // saison active
    const sansPouleEn24 = [coupe("c24", "s24"), ...club.slice(2)];
    expect(selectionValide({ equipes: sansPouleEn24, saisons, equipeId: "d25", saisonId: "s24" }).equipe?.id).toBe("c24");
  });
});

