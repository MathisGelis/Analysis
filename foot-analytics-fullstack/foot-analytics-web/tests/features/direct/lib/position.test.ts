import { describe, expect, it } from "vitest";

import { centreDeZone, deplacer, distanceAuBut, pointDepuisPosition, positionDepuisPoint, zoneDePosition } from "@/features/direct/lib/position";

describe("position d'un tir", () => {
  it("le haut du demi-terrain est la ligne de but adverse, le bas le milieu", () => {
    expect(positionDepuisPoint(0.5, 0)).toEqual({ posX: 1, posY: 0.5 });
    expect(positionDepuisPoint(0, 1)).toEqual({ posX: 0.5, posY: 0 });
    expect(positionDepuisPoint(2, -1)).toEqual({ posX: 1, posY: 1 });
  });

  it("aller-retour entre un point et une position", () => {
    const p = positionDepuisPoint(0.3, 0.4);
    const { fx, fy } = pointDepuisPosition(p);
    expect(fx).toBeCloseTo(0.3, 3);
    expect(fy).toBeCloseTo(0.4, 3);
  });

  it("la zone derivee suit les tiers du terrain entier et les cinq couloirs", () => {
    expect(zoneDePosition({ posX: 0.95, posY: 0.5 })).toEqual({ tier: 0, couloir: 2 });
    expect(zoneDePosition({ posX: 0.7, posY: 0.01 })).toEqual({ tier: 0, couloir: 0 });
    expect(zoneDePosition({ posX: 0.55, posY: 1 })).toEqual({ tier: 1, couloir: 4 });
    expect(zoneDePosition({ posX: 0.2, posY: 0.79 })).toEqual({ tier: 2, couloir: 3 });
  });

  it("le centre d'une zone retombe dans la meme zone", () => {
    for (let t = 0; t < 3; t++) for (let c = 0; c < 5; c++) expect(zoneDePosition(centreDeZone(t, c))).toEqual({ tier: t, couloir: c });
  });

  it("la distance au but : le point de penalty est a 11 m, l'axe a la ligne de but a 0", () => {
    expect(distanceAuBut({ posX: 1 - 11 / 105, posY: 0.5 })).toBeCloseTo(11, 1);
    expect(distanceAuBut({ posX: 1, posY: 0.5 })).toBeCloseTo(0, 5);
  });

  it("les fleches deplacent d'un pas sans sortir du demi-terrain", () => {
    const p = deplacer({ posX: 0.9, posY: 0.5 }, 1, 0);
    expect(p.posY).toBeGreaterThan(0.5);
    expect(deplacer({ posX: 1, posY: 0.5 }, 0, 5).posX).toBe(1);
    expect(deplacer({ posX: 0.5, posY: 0.5 }, 0, -5).posX).toBe(0.5);
    expect(deplacer({ posX: 0.9, posY: 0 }, -5, 0).posY).toBe(0);
  });
});
