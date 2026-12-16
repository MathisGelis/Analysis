import { describe, expect, it } from "vitest";

import { categorieExercicePour } from "@/features/exercices/lib/categorie-equipe";

const CATEGORIES = ["U6-U7", "U8-U9", "U10-U11", "U12-U13", "U14-U15", "U16-U17", "U18-U19", "Seniors", "Vétérans"];

describe("categorieExercicePour", () => {
  it("maps senior and veteran teams", () => {
    expect(categorieExercicePour("Seniors", CATEGORIES)).toBe("Seniors");
    expect(categorieExercicePour("seniors", CATEGORIES)).toBe("Seniors");
    expect(categorieExercicePour("Veterans", CATEGORIES)).toBe("Vétérans");
  });
  it("maps youth teams to the band that contains them", () => {
    expect(categorieExercicePour("U15", CATEGORIES)).toBe("U14-U15");
    expect(categorieExercicePour("U13", CATEGORIES)).toBe("U12-U13");
    expect(categorieExercicePour("U7", CATEGORIES)).toBe("U6-U7");
    expect(categorieExercicePour("U20", CATEGORIES)).toBe("U18-U19");
  });
  it("gives no filter for an unknown or empty category", () => {
    expect(categorieExercicePour(null, CATEGORIES)).toBeNull();
    expect(categorieExercicePour("Féminines", CATEGORIES)).toBeNull();
  });
});
