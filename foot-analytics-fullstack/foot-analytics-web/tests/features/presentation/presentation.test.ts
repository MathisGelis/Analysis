import { describe, expect, it } from "vitest";

import { contactCommercial } from "@/features/presentation/lib/contact";
import { CLASSEMENT, MINUTES_POSSIBLES, NOTRE_CLUB, ONZE, TEMPS_DE_JEU } from "@/features/presentation/lib/exemple";
import { echelle, projeter, type Vue } from "@/features/presentation/lib/perspective";

describe("adresse de contact", () => {
  it("rend l'adresse, sans espaces autour", () => {
    expect(contactCommercial({ CONTACT_COMMERCIAL: " club@exemple.test " })).toBe("club@exemple.test");
  });
  it.each([undefined, "", "  ", "pas une adresse", "a@b", "a@b.fr<script>", "a@b.fr?cc=c@d.fr", "a%0a@b.fr"])("rend null pour %j", (v) => {
    expect(contactCommercial({ CONTACT_COMMERCIAL: v })).toBeNull();
  });
  it("ne reprend pas l'adresse RGPD", () => {
    expect(contactCommercial({ LEGAL_CONTACT_RGPD: "rgpd@exemple.test" })).toBeNull();
  });
});

describe("perspective du stade", () => {
  const vue: Vue = { largeur: 1000, hauteur: 800, horizon: 400, centre: 500, recul: 30 };

  it("rapetisse avec la distance et reste sous l'horizon", () => {
    expect(echelle(vue, 0)).toBeGreaterThan(echelle(vue, 105));
    expect(projeter(vue, 34, 105)[1]).toBeGreaterThan(vue.horizon);
    expect(projeter(vue, 34, 0)[1]).toBeCloseTo(832);
  });
  it("garde le terrain symetrique autour de son axe", () => {
    expect(projeter(vue, 34, 50)[0]).toBe(500);
    expect(projeter(vue, 0, 50)[0] + projeter(vue, 68, 50)[0]).toBeCloseTo(1000);
  });
});

describe("donnees d'exemple", () => {
  it("onze numeros differents, tous sur le terrain", () => {
    expect(new Set(ONZE.map((j) => j.numero)).size).toBe(11);
    expect(ONZE.every((j) => j.long > 0 && j.long < 105 && j.large > 0 && j.large < 68)).toBe(true);
  });
  it("classement et temps de jeu coherents", () => {
    const points = CLASSEMENT.map((e) => e.points);
    expect(points).toEqual([...points].sort((a, b) => b - a));
    expect(CLASSEMENT.some((e) => e.nom === NOTRE_CLUB)).toBe(true);
    expect(TEMPS_DE_JEU.every((j) => j.minutes <= MINUTES_POSSIBLES)).toBe(true);
  });
});
