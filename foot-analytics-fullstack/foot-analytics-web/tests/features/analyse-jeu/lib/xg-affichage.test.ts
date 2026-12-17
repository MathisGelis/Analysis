import { describe, expect, it } from "vitest";

import type { TirCarte } from "@/features/analyse-jeu/lib/jeu-types";
import { courbeXg, phraseCalibrage, tirsPositionnes, xgFinal } from "@/features/analyse-jeu/lib/xg-affichage";

const tir = (minute: number, xg: number, extra: Partial<TirCarte> = {}): TirCarte => ({ type: "tir", resultat: "non_cadre", minute, tier: 0, couloir: 2, cadre: null, xg, ...extra });

describe("courbe de xG d'un match", () => {
  it("cumule dans l'ordre des minutes et marque les buts", () => {
    const c = courbeXg([tir(60, 0.2, { resultat: "but" }), tir(10, 0.1), tir(30, 0)]);
    expect(c.map((p) => p.minute)).toEqual([0, 10, 60]);
    expect(c.map((p) => +p.xg.toFixed(2))).toEqual([0, 0.1, 0.3]);
    expect(c[2].but).toBe(true);
    expect(xgFinal(c)).toBeCloseTo(0.3, 5);
  });
  it("sans tir : un seul point a zero", () => {
    expect(courbeXg([])).toEqual([{ minute: 0, xg: 0, but: false }]);
    expect(xgFinal([])).toBe(0);
  });
});

describe("phrase du calibrage", () => {
  it("dit le volume, le facteur et la fiabilite, ou l'absence de calibrage", () => {
    expect(phraseCalibrage(undefined)).toBe("");
    expect(phraseCalibrage({ facteur: 1, tirs: 0, buts: 0, xgBrut: 0, fiabilite: "faible" })).toMatch(/aucun tir placé/);
    expect(phraseCalibrage({ facteur: 1, tirs: 4, buts: 1, xgBrut: 0.9, fiabilite: "faible" })).toMatch(/pas assez pour calibrer/);
    expect(phraseCalibrage({ facteur: 0.94, tirs: 38, buts: 3, xgBrut: 3.4, fiabilite: "moyenne" })).toBe("xG calibré sur 38 tirs placés du club (× 0,94), fiabilité moyenne.");
  });
});

describe("tirs positionnes", () => {
  it("separe les tirs places, ceux sans position, ceux de plus loin que le milieu, et ignore les penaltys", () => {
    const r = tirsPositionnes([tir(1, 0.1, { posX: 0.9, posY: 0.5 }), tir(2, 0.1), tir(3, 0.02, { posX: 0.3, posY: 0.5 }), tir(4, 0.76, { type: "penalty", posX: 0.9, posY: 0.5 })]);
    expect(r.places).toHaveLength(1);
    expect(r.sansPosition).toBe(1);
    expect(r.loin).toBe(1);
  });
});
