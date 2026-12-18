import { describe, expect, it } from "vitest";

import { motsDeSante } from "@/shared/lib/sante-texte";

describe("motsDeSante", () => {
  it("repere le vocabulaire medical, sans casse ni accents, sans doublon", () => {
    expect(motsDeSante("Entorse de la cheville, IRM prévue ; encore une entorse")).toEqual(["Entorse", "IRM"]);
    expect(motsDeSante("Il voit le KINÉ lundi, douleur au genou")).toEqual(["KINÉ", "douleur"]);
  });

  it("ne dit rien d'un texte sportif", () => {
    expect(motsDeSante("Bon pressing, à travailler : les transitions et le jeu long")).toEqual([]);
    expect(motsDeSante("")).toEqual([]);
    expect(motsDeSante(null)).toEqual([]);
  });

  it("mots entiers seulement", () => {
    expect(motsDeSante("radiographie de la tactique, radios du club")).toEqual([]);
  });
});
