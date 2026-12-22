import { describe, expect, it } from "vitest";

import { dateCourteFr, dateLongueFr, libelleJournee } from "@/features/matchs/lib/matchs-equipe";

describe("libelles de date et de journee", () => {
  it("ecrit la journee une seule fois, quelle que soit la source", () => {
    expect(libelleJournee("11")).toBe("J11");
    expect(libelleJournee("J11")).toBe("J11");
    expect(libelleJournee(null)).toBe("–");
    expect(libelleJournee("—")).toBe("–");
  });

  it("ecrit les dates en francais", () => {
    expect(dateCourteFr("2026-11-08")).toBe("8 nov. 2026");
    expect(dateLongueFr("2027-01-10")).toBe("dimanche 10 janvier 2027");
  });

  it("rend une date illisible telle quelle", () => {
    expect(dateCourteFr("a confirmer")).toBe("a confirmer");
    expect(dateCourteFr(null)).toBe("");
  });
});
