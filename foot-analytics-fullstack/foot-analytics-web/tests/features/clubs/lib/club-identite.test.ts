import { describe, expect, it } from "vitest";

import { contraste, encreSur, hashTexte, identiteClub, initialesClub, NB_MOTIFS, TEINTES } from "@/features/clubs/lib/club-identite";

describe("initialesClub", () => {
  // Noms reels (tronques par la FFF) du jeu de donnees.
  it.each([
    ["O. Lyon Sud", "LS"],
    ["F.C. Meys Grezieu", "MG"],
    ["A.S. De Montchat Lyo", "ML"],
    ["A.S. Portugaise Vaul", "PV"],
    ["Ev.S. Genas Azieu", "GA"],
    ["F.C. St Paul En Jare", "PJ"],
    ["Fc Colombier-Satolas", "CS"],
    ["Grand Ouest Associat", "GO"],
    ["O.S. Pouilly Pommier", "PP"],
    ["Chaponnay Mar", "CM"],
    ["Crest Aouste", "CA"],
  ])("%s -> %s (deux mots significatifs)", (nom, attendu) => expect(initialesClub(nom)).toBe(attendu));

  it.each([
    ["Neuville S/S", "NEU"],
    ["Scol", "SCO"],
    ["Am.Laiq. Mions", "MIO"],
    ["C.S. Ozon", "OZO"],
    ["Grigny F.C.", "GRI"],
    ["Latino Afc", "LAT"],
    ["Venissieux Fc", "VEN"],
    ["Ent.S. Revermontoise", "REV"],
    ["Ent.S. St Priest", "PRI"],
  ])("%s -> %s (un mot significatif)", (nom, attendu) => expect(initialesClub(nom)).toBe(attendu));

  it("accents ignores, nom vide ou fait de mots vides : repli sans planter", () => {
    expect(initialesClub("Étoile Sportive")).toBe("ETO"); // "sportive" est un mot d'appareil
    expect(initialesClub("F.C. A.S.")).toBe("FCA");
    expect(initialesClub("")).toBe("?");
    expect(initialesClub(null)).toBe("?");
  });
});

describe("identiteClub", () => {
  it("deterministe : même id, même identité", () => {
    const a = identiteClub({ id: "934df026", nom: "O. Lyon Sud" });
    expect(identiteClub({ id: "934df026", nom: "O. Lyon Sud" })).toEqual(a);
  });
  it("teinte et motif dans les plages valides, et bien repartis sur beaucoup de clubs", () => {
    const vus = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const { teinte, motif } = identiteClub({ id: `club-${i}-${hashTexte(String(i))}`, nom: "X" });
      expect(TEINTES).toContain(teinte);
      expect(motif).toBeGreaterThanOrEqual(0);
      expect(motif).toBeLessThan(NB_MOTIFS);
      vus.add(`${teinte}/${motif}`);
    }
    expect(vus.size).toBeGreaterThanOrEqual(12);
  });
  it("la couleur par défaut de la base n'est pas une vraie couleur ; une couleur choisie l'est", () => {
    expect(identiteClub({ id: "a", nom: "A", couleur: "#b6f24a" }).couleurPerso).toBeNull();
    expect(identiteClub({ id: "a", nom: "A", couleur: "#B6F24A" }).couleurPerso).toBeNull();
    expect(identiteClub({ id: "a", nom: "A", couleur: "#5ab8ff" }).couleurPerso).toBe("#5ab8ff");
    expect(identiteClub({ id: "a", nom: "A", couleur: "rouge" }).couleurPerso).toBeNull();
  });
});

describe("encreSur (le numero sur le maillot)", () => {
  const lum = (h: string) => {
    const [r, v, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * v + 0.0722 * b;
  };
  it("noir sur clair, blanc sur fonce", () => {
    expect(encreSur("#FFFFFF")).toBe("#000000");
    expect(encreSur("#10204A")).toBe("#FFFFFF");
  });
  it("reste lisible (4,5:1) sur toutes les couleurs", () => {
    for (let r = 0; r < 256; r += 51) for (let v = 0; v < 256; v += 51) for (let b = 0; b < 256; b += 51) {
      const fond = "#" + [r, v, b].map((x) => x.toString(16).padStart(2, "0")).join("");
      const [a, c] = [lum(fond), lum(encreSur(fond))].sort((x, y) => y - x);
      expect((a + 0.05) / (c + 0.05), fond).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("couleurs du club", () => {
  it("la seconde couleur suit la premiere, jamais seule ni invalide", () => {
    expect(identiteClub({ id: "x", couleur: "#174987", couleur2: "#c62a37" })).toMatchObject({ couleurPerso: "#174987", couleurSecondaire: "#c62a37" });
    expect(identiteClub({ id: "x", couleur: "#174987" }).couleurSecondaire).toBeNull();
    expect(identiteClub({ id: "x", couleur: "#174987", couleur2: "red;x" }).couleurSecondaire).toBeNull();
    expect(identiteClub({ id: "x", couleur: "#b6f24a", couleur2: "#c62a37" })).toMatchObject({ couleurPerso: null, couleurSecondaire: null });
  });
  it("contraste : de 1 (identiques) a 21 (noir sur blanc), dans les deux sens", () => {
    expect(contraste("#174987", "#174987")).toBeCloseTo(1);
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contraste("#ffffff", "#174987")).toBeCloseTo(contraste("#174987", "#ffffff"));
  });
});
