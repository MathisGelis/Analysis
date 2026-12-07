import { describe, expect, it } from "vitest";

import { compteValide, pointsPerdus, totalSanctions } from "@/features/classement/lib/fair-play";

const POIDS = [2, 4, 5, 6, 8, 10];

describe("fair-play : total", () => {
  it("pondère chaque durée de suspension", () => {
    expect(totalSanctions([3, 1, 0, 0, 0, 0], POIDS)).toBe(10);
    expect(totalSanctions([5, 0, 1, 1, 0, 0], POIDS)).toBe(21);
    expect(totalSanctions([0, 0, 0, 0, 1, 1], POIDS)).toBe(18);
  });
  it("lit une saisie invalide comme 0 et plafonne à 99", () => {
    expect(compteValide("abc")).toBe(0);
    expect(compteValide(-4)).toBe(0);
    expect(compteValide(250)).toBe(99);
    expect(compteValide("3.7")).toBe(3);
    expect(totalSanctions([], POIDS)).toBe(0);
  });
});

describe("fair-play : points perdus", () => {
  it("rien sous 38, puis -1 par tranche de 5", () => {
    expect([0, 37].map(pointsPerdus)).toEqual([0, 0]);
    expect([38, 42, 43, 47, 48, 52, 53, 57, 58].map(pointsPerdus)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5]);
  });
});
