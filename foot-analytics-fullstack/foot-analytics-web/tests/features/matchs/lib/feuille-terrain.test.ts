import { describe, expect, it } from "vitest";

import { faitPrincipal, groupesDeLaFrise, lignesDuDispositif, minuteFait, phraseFait, placesDuDispositif } from "@/features/matchs/lib/feuille-terrain";
import type { EvenementMatch } from "@/shared/lib/types";

const e = (type: EvenementMatch["type"], minute: number, plus: Partial<EvenementMatch> = {}): EvenementMatch =>
  ({ type, minute, arret: 0, joueur: "MARTIN Paul", equipe: "dom", ...plus });

describe("feuille sur le terrain", () => {
  it("lit le dispositif, 4-4-2 par defaut", () => {
    expect(lignesDuDispositif("4-2-3-1")).toEqual([1, 4, 2, 3, 1]);
    expect(lignesDuDispositif(null)).toEqual([1, 4, 4, 2]);
    expect(lignesDuDispositif("?")).toEqual([1, 4, 4, 2]);
  });
  it("place onze joueurs, le gardien devant son but, personne dans l'autre moitie", () => {
    for (const f of ["4-3-3", "4-2-3-1", "4-1-2-1-2", null]) {
      const places = placesDuDispositif(f);
      expect(places).toHaveLength(11);
      expect(places[0].largeur).toBe(0.5);
      expect(Math.min(...places.slice(1).map((p) => p.profondeur))).toBeGreaterThan(places[0].profondeur);
      expect(Math.max(...places.map((p) => p.profondeur))).toBeLessThan(1);
    }
  });
  it("regroupe les faits trop proches d'une meme equipe, jamais ceux des deux equipes", () => {
    const g = groupesDeLaFrise([e("carton", 62, { sousType: "jaune" }), e("remplacement", 60), e("but", 61, { equipe: "ext" }), e("but", 70)]);
    expect(g.map((x) => [x.cote, x.minute, x.faits.length])).toEqual([["dom", 60, 2], ["dom", 70, 1], ["ext", 61, 1]]);
  });
  it("montre le but avant le carton, le rouge avant le jaune", () => {
    const jaune = e("carton", 1, { sousType: "jaune" }), rouge = e("carton", 2, { sousType: "rouge" }), but = e("but", 3);
    expect(faitPrincipal([jaune, rouge])).toBe(rouge);
    expect(faitPrincipal([rouge, but])).toBe(but);
  });
  it("ecrit le fait en toutes lettres", () => {
    expect(phraseFait(e("remplacement", 60, { joueur2: "PETIT Luc" }))).toBe("PETIT Luc remplace MARTIN Paul");
    expect(minuteFait({ minute: 45, arret: 2 })).toBe("45+2′");
  });
});
