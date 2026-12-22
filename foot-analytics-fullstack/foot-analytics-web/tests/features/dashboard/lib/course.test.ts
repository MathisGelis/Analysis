import { describe, expect, it } from "vitest";

import { courbeRival, joursAvant, libelleSerieIssue, pointsCumules, serieEnCours } from "@/features/dashboard/lib/course";
import type { Issue } from "@/shared/lib/types";

const r = (s: string) => [...s].map((issue) => ({ issue: issue as Issue }));

describe("course en tete", () => {
  it("cumule trois points par victoire et un par nul", () => {
    expect(pointsCumules(r("VNDV"))).toEqual([3, 4, 4, 7]);
  });
  it("ne trace le rival que si sa courbe arrive aux points du classement", () => {
    expect(courbeRival(r("VVN"), 7)).toEqual([3, 6, 7]);
    expect(courbeRival(r("VVN"), 10)).toBeNull(); // une feuille manque
    expect(courbeRival([], 0)).toBeNull();
  });
  it("compte la serie en cours depuis le dernier match", () => {
    expect(serieEnCours(r("DVVV"))).toEqual({ issue: "V", longueur: 3 });
    expect(serieEnCours([])).toBeNull();
    expect(libelleSerieIssue("V", 3)).toBe("victoires de suite");
    expect(libelleSerieIssue("N", 1)).toBe("nul");
  });
  it("compte les jours entiers, sans tenir compte de l'heure", () => {
    const soir = new Date(2026, 11, 22, 23, 30);
    expect(joursAvant(new Date(2026, 11, 23).getTime(), soir)).toBe(1);
    expect(joursAvant(new Date(2026, 11, 22).getTime(), soir)).toBe(0);
    expect(joursAvant(0, soir)).toBeNull();
  });
});
