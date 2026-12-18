import { reglesPour } from "@/features/audit/alertes";

describe("alerte sur les exports de droits des personnes", () => {
  it("les exports de joueurs et de comptes sont surveillés (dix en une heure)", () => {
    for (const action of ["droits.export_joueur", "droits.export_compte"]) {
      const regles = reglesPour(action);
      expect(regles.map((r) => r.alerte)).toEqual(["alerte.exports_droits_massifs"]);
      expect(regles[0]).toMatchObject({ parCompte: true, fenetreMin: 60, seuil: 10 });
    }
    expect(reglesPour("droits.effacement_joueur")).toHaveLength(0);
  });
});
