import { describe, expect, it } from "vitest";

import { cleJoueur, comparer, ecrireSelection, type JoueurChamp, lireSelection, lecture, meilleurs, MESURES, mesuresDe, mesuresDuRadar, percentile, proposer } from "@/features/comparateur/lib/comparateur";

const j = (nom: string, extra: Partial<JoueurChamp> = {}): JoueurChamp => ({
  id: nom.toLowerCase(), licence: null, nom, prenom: "Test", clubId: "c1", poste: "M", matchs: 10, titularisations: 8, minutes: 800, buts: 2, passesDecisives: 3,
  cartonsJaunes: 1, cartonsRouges: 0, ...extra,
});

describe("selection et identifiants", () => {
  it("la cle d'un joueur : fiche, licence, puis nom dans son club", () => {
    expect(cleJoueur({ id: "abc", licence: "L1", nom: "A", prenom: null, clubId: "c" })).toBe("abc");
    expect(cleJoueur({ id: null, licence: "L1", nom: "A", prenom: null, clubId: "c" })).toBe("lic:L1");
    expect(cleJoueur({ id: null, licence: null, nom: "A", prenom: "B", clubId: "c" })).toBe("n:c|A|B");
  });
  it("lit l'URL sans doublon ni plus de quatre joueurs", () => {
    expect(lireSelection("a, b,a,c,d,e")).toEqual(["a", "b", "c", "d"]);
    expect(lireSelection(undefined)).toEqual([]);
    expect(lireSelection(["a", "b"])).toEqual(["a", "b"]);
    expect(ecrireSelection(["a", "b"])).toBe("a,b");
  });
});

describe("mesures", () => {
  it("rapporte a 90 minutes, sans inventer ce qui manque", () => {
    const m = mesuresDe(j("Maret", { minutes: 900, buts: 5, passesDecisives: 2, matchs: 10, titularisations: 9, cartonsJaunes: 2, cartonsRouges: 1 }));
    expect(m.butsPar90).toBe(0.5);
    expect(m.passesPar90).toBe(0.2);
    expect(m.minutesParMatch).toBe(90);
    expect(m.titulairePct).toBe(90);
    expect(m.cartonsPar90).toBe(0.5);
    const vide = mesuresDe(j("Absent", { minutes: 0, matchs: 0, titularisations: 0 }));
    expect(Object.values(vide).every((v) => v === null)).toBe(true);
  });
});

describe("rang parmi les joueurs du meme poste", () => {
  it("percentile : le plus haut vaut 100, les egalites sont a mi-chemin, une mesure inverse retourne l'echelle", () => {
    expect(percentile(5, [1, 2, 3, 4])).toBe(100);
    expect(percentile(0, [1, 2, 3, 4])).toBe(0);
    expect(percentile(2, [2, 2])).toBe(50);
    expect(percentile(0, [1, 2, 3, 4], true)).toBe(100);
    expect(percentile(1, [])).toBeNull();
  });

  it("compare a la poule : seuls les joueurs du meme poste, avec assez de minutes, servent de reference", () => {
    const pool = [
      j("A", { buts: 0 }), j("B", { buts: 2 }), j("C", { buts: 4 }), j("D", { buts: 6 }),
      j("Defenseur", { poste: "D", buts: 20 }), // un autre poste : ne compte pas
      j("Peu", { buts: 30, minutes: 100 }), // trop peu de minutes : ne compte pas
    ];
    const [l] = comparer([j("Moi", { buts: 5 })], pool);
    expect(l.famille).toBe("milieu");
    expect(l.rangs.butsPar90).toBe(75);
    expect(l.fiable).toBe(true);
    expect(comparer([j("Peu", { minutes: 300 })], pool)[0].fiable).toBe(false);
  });

  it("une valeur absente n'a pas de rang", () => {
    const [l] = comparer([j("Absent", { minutes: 0, matchs: 0 })], [j("A")]);
    expect(l.rangs.butsPar90).toBeNull();
  });
});

describe("lecture", () => {
  const pool = [j("A", { buts: 0 }), j("B", { buts: 6 })];
  it("meilleurs : en tete de chaque mesure, l'inverse pour les cartons, rien s'ils sont tous egaux", () => {
    const l = comparer([j("Haut", { buts: 6, cartonsJaunes: 5 }), j("Bas", { buts: 1, cartonsJaunes: 0 })], pool);
    expect(meilleurs(l, MESURES[0])).toEqual(new Set(["haut"]));
    expect(meilleurs(l, MESURES[4])).toEqual(new Set(["bas"]));
    expect(meilleurs(comparer([j("X"), j("Y")], pool), MESURES[0])).toEqual(new Set());
  });
  it("le radar d'un groupe de gardiens se limite au temps de jeu et a la discipline", () => {
    const g = comparer([j("G1", { poste: "GB" }), j("G2", { poste: "GB" })], pool);
    expect(mesuresDuRadar(g).map((m) => m.cle)).toEqual(["minutesParMatch", "titulairePct", "cartonsPar90"]);
    expect(mesuresDuRadar(comparer([j("M1"), j("G")], pool)).length).toBe(5);
  });
  it("la phrase nomme le meilleur profil et signale les minutes faibles ; il faut deux joueurs", () => {
    const l = comparer([j("Haut", { buts: 6, prenom: "A" }), j("Bas", { buts: 0, prenom: "B", minutes: 300 })], pool);
    const t = lecture(l, mesuresDuRadar(l));
    expect(t).toMatch(/A Haut a le meilleur profil moyen/);
    expect(t).toMatch(/B Bas n'a joué que 300 minutes/);
    expect(lecture(l.slice(0, 1), mesuresDuRadar(l))).toMatch(/au moins deux joueurs/);
  });
});

describe("choix des joueurs", () => {
  const pool = [j("Élodie", { poste: "A", minutes: 500 }), j("Martin", { poste: "D", minutes: 900 }), j("Marty", { poste: "D", minutes: 100, clubId: "c2" })];
  it("filtre par poste, nom sans accent, club ; exclut les deja choisis ; les plus utilises d'abord", () => {
    const base = { poste: "tous" as const, recherche: "", clubId: null, exclus: new Set<string>() };
    expect(proposer(pool, base).map((x) => x.nom)).toEqual(["Martin", "Élodie", "Marty"]);
    expect(proposer(pool, { ...base, poste: "defenseur" }).map((x) => x.nom)).toEqual(["Martin", "Marty"]);
    expect(proposer(pool, { ...base, recherche: "elodie" }).map((x) => x.nom)).toEqual(["Élodie"]);
    expect(proposer(pool, { ...base, clubId: "c2" }).map((x) => x.nom)).toEqual(["Marty"]);
    expect(proposer(pool, { ...base, exclus: new Set(["martin"]) }).map((x) => x.nom)).toEqual(["Élodie", "Marty"]);
  });
});
