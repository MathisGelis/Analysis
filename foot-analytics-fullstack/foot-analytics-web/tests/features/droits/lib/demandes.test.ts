import { describe, expect, it } from "vitest";

import { CATEGORIES_SIGNALEMENT, estTerminee, joursRestants, libelleStatut, libelleType, TYPES_DEMANDE } from "@/features/droits/lib/demandes";

describe("demandes de droits : vocabulaire", () => {
  it("nomme chaque type, dont le signalement du staff", () => {
    expect(libelleType("signalement")).toBe("Signalement du staff");
    for (const t of TYPES_DEMANDE) expect(libelleType(t.id)).toBe(t.libelle);
    expect(libelleType("inconnu")).toBe("inconnu");
  });

  it("les catégories de signalement sont une liste fermée, sans texte libre", () => {
    expect(CATEGORIES_SIGNALEMENT.map((c) => c.id)).toEqual(["identite", "poste", "statistiques", "cartons", "score", "autre"]);
  });

  it("une demande traitée ou refusée est terminée", () => {
    expect(["traitee", "refusee"].every(estTerminee)).toBe(true);
    expect(["recue", "en_cours"].some(estTerminee)).toBe(false);
    expect(libelleStatut("en_cours")).toBe("En cours");
  });

  it("compte les jours restants, négatifs en retard", () => {
    const maintenant = new Date("2026-01-10T00:00:00.000Z");
    expect(joursRestants("2026-01-31T00:00:00.000Z", maintenant)).toBe(21);
    expect(joursRestants("2026-01-05T00:00:00.000Z", maintenant)).toBe(-5);
  });
});
