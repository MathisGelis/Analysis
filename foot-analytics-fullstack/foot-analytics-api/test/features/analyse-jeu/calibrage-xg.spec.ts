import { avecCalibrage, calibrageDesTirs, MIN_TIRS, TIRS_PLEIN } from "@/features/analyse-jeu/calibrage-xg";
import { xgDuTir } from "@/features/analyse-jeu/xg";

/** n tirs identiques, en face du but a 11 m, dont `buts` marques. */
const tirs = (n: number, buts: number) =>
  Array.from({ length: n }, (_, i) => ({ type: "tir", posX: 1 - 11 / 105, posY: 0.5, resultat: i < buts ? "but" : "non_cadre" }));

describe("calibrage du xG sur les tirs du club", () => {
  it("sans assez de tirs positionnes, le modele de reference seul (facteur 1)", () => {
    const c = calibrageDesTirs(tirs(MIN_TIRS - 1, MIN_TIRS - 1));
    expect(c.facteur).toBe(1);
    expect(c.tirs).toBe(MIN_TIRS - 1);
    expect(c.fiabilite).toBe("faible");
    expect(calibrageDesTirs([]).facteur).toBe(1);
  });

  it("les tirs saisis par zone, les penaltys et les corners ne comptent pas", () => {
    const melange = [
      ...tirs(12, 4),
      { type: "tir", zoneTier: 0, zoneCouloir: 2, resultat: "but" },
      { type: "penalty", posX: 0.9, posY: 0.5, resultat: "but" },
      { type: "corner", posX: 0.9, posY: 0.5 },
    ];
    expect(calibrageDesTirs(melange).tirs).toBe(12);
  });

  it("un club qui marque plus que le modele est releve, un club qui marque moins est abaisse, dans des bornes", () => {
    const attendu = xgDuTir({ type: "tir", posX: 1 - 11 / 105, posY: 0.5 }) * 40;
    const efficace = calibrageDesTirs(tirs(40, Math.round(attendu * 1.5)));
    const maladroit = calibrageDesTirs(tirs(40, Math.round(attendu * 0.5)));
    expect(efficace.facteur).toBeGreaterThan(1);
    expect(maladroit.facteur).toBeLessThan(1);
    expect(calibrageDesTirs(tirs(200, 200)).facteur).toBe(1.3);
    expect(calibrageDesTirs(tirs(200, 0)).facteur).toBe(0.7);
  });

  it("le poids du calibrage grandit avec le nombre de tirs, jusqu'a son plein poids", () => {
    const ecart = (n: number) => Math.abs(calibrageDesTirs(tirs(n, n)).facteur - 1);
    expect(ecart(20)).toBeLessThan(ecart(60));
    expect(ecart(TIRS_PLEIN)).toBeCloseTo(0.3, 5);
    expect(calibrageDesTirs(tirs(20, 0)).fiabilite).toBe("faible");
    expect(calibrageDesTirs(tirs(60, 0)).fiabilite).toBe("moyenne");
    expect(calibrageDesTirs(tirs(TIRS_PLEIN, 0)).fiabilite).toBe("bonne");
  });

  it("un club qui marque exactement ce que le modele attend garde un facteur proche de 1", () => {
    const p = xgDuTir({ type: "tir", posX: 1 - 11 / 105, posY: 0.5 });
    const c = calibrageDesTirs(tirs(100, Math.round(p * 100)));
    expect(Math.abs(c.facteur - 1)).toBeLessThan(0.05);
  });

  it("le facteur ne multiplie que les tirs positionnes ; il s'applique a notre cote, pas a l'adversaire", () => {
    const base = xgDuTir({ type: "tir", posX: 0.9, posY: 0.5 });
    expect(xgDuTir({ type: "tir", posX: 0.9, posY: 0.5, calibrage: 1.2 })).toBeCloseTo(base * 1.2, 3);
    expect(xgDuTir({ type: "tir", zoneTier: 0, zoneCouloir: 2, calibrage: 1.2 })).toBe(
      xgDuTir({ type: "tir", zoneTier: 0, zoneCouloir: 2 }),
    );
    const evs = avecCalibrage([{ cote: "dom" }, { cote: "ext" }], "dom", 1.2);
    expect(evs.map((e) => e.calibrage)).toEqual([1.2, 1]);
  });
});
