import {
  blessureExpiree,
  cleFeuille,
  compteASupprimer,
  dureesConservation,
  finDeSaison,
  saisonExpiree,
} from "@/features/conservation/conservation";

const LE = new Date(Date.UTC(2026, 11, 17));

describe("durees de conservation", () => {
  it("valeurs par defaut et reglages, une valeur invalide garde le defaut", () => {
    expect(dureesConservation({})).toEqual({ santeAnnees: 3, joueurSaisons: 5, compteDesactiveMois: 12 });
    expect(
      dureesConservation({ CONSERVATION_SANTE_ANNEES: "2", CONSERVATION_JOUEUR_SAISONS: "abc", CONSERVATION_COMPTE_DESACTIVE_MOIS: "0" }),
    ).toEqual({
      santeAnnees: 2,
      joueurSaisons: 5,
      compteDesactiveMois: 12,
    });
  });

  it("fin de saison : le 30 juin qui suit (une saison va de juillet a juin)", () => {
    expect(finDeSaison("2023-09-10")?.toISOString().slice(0, 10)).toBe("2024-06-30");
    expect(finDeSaison("15/03/2024")?.toISOString().slice(0, 10)).toBe("2024-06-30");
    expect(finDeSaison("2024-07-01")?.toISOString().slice(0, 10)).toBe("2025-06-30");
    expect(finDeSaison("illisible")).toBeNull();
  });

  it("une blessure expire trois ans apres la fin de sa saison ; sans date, on part de son enregistrement", () => {
    expect(blessureExpiree("2023-03-10", LE, LE, 3)).toBe(true); // fin 30/06/2023 + 3 ans = 30/06/2026, depasse
    expect(blessureExpiree("2022-10-10", LE, LE, 3)).toBe(true); // fin 30/06/2023 + 3 ans = 30/06/2026, depasse
    expect(blessureExpiree("2023-10-10", LE, LE, 3)).toBe(false); // fin 30/06/2024 + 3 ans = 30/06/2027
    expect(blessureExpiree(null, new Date(Date.UTC(2021, 0, 1)), LE, 3)).toBe(true);
    expect(blessureExpiree(null, new Date(Date.UTC(2025, 0, 1)), LE, 3)).toBe(false);
  });

  it("saisons sorties de la periode, comptes a supprimer, cle d'une ligne de feuille", () => {
    expect(saisonExpiree(2021, 2026, 5)).toBe(true);
    expect(saisonExpiree(2022, 2026, 5)).toBe(false);
    expect(compteASupprimer({ role: "user", desactiveLe: "2025-11-01T00:00:00.000Z" }, LE, 12)).toBe(true);
    expect(compteASupprimer({ role: "user", desactiveLe: "2026-01-01T00:00:00.000Z" }, LE, 12)).toBe(false);
    expect(compteASupprimer({ role: "admin", desactiveLe: "2020-01-01T00:00:00.000Z" }, LE, 12)).toBe(false);
    expect(compteASupprimer({ role: "referent", desactiveLe: null }, LE, 12)).toBe(false);
    expect(cleFeuille("c", " martin ", "Lucas")).toBe("c|MARTIN|LUCAS");
  });
});
