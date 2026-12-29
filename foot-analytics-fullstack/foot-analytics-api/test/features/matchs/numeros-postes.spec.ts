import {
  ligneDuNumero,
  numeroDePoste,
  LIBELLE_POSTE,
  NUMEROS_DE_POSTE,
  posteDuNumero,
  POSTE_PAR_NUMERO,
  posteFiche,
  lireNumeros,
  posteDepuisMatchs,
  posteDuStaff,
} from "@/features/matchs/numeros-postes";

describe("convention numero -> poste", () => {
  it("suit celle du staff : 1 GB, 2 DD, 3 DG, 4 DCD, 5 DCG, 6 MDC, 7 AG, 8 MC, 9 BU, 10 MO, 11 AD", () => {
    expect(NUMEROS_DE_POSTE.map((n) => posteDuNumero(n))).toEqual(["GB", "DD", "DG", "DCD", "DCG", "MDC", "AG", "MC", "BU", "MO", "AD"]);
    for (const poste of Object.values(POSTE_PAR_NUMERO)) expect(LIBELLE_POSTE[poste]).toBeTruthy();
  });

  it("le 16 est un gardien : poste, ligne et fiche", () => {
    expect(posteDuNumero(16)).toBe("GB");
    expect(ligneDuNumero(16)).toBe("GB");
    expect(posteFiche(16)).toBe("GB");
    expect(numeroDePoste(16)).toBe(1);
    expect([1, 5, 11, 12, 23].map(numeroDePoste)).toEqual([1, 5, 11, 12, 23]);
  });

  it("au-dela de 11, ou hors entier : pas de poste (un remplacant)", () => {
    for (const n of [0, 12, 23, -1, 4.5, NaN, null, undefined]) {
      expect(posteDuNumero(n as number)).toBeNull();
      expect(ligneDuNumero(n as number)).toBeNull();
      expect(posteFiche(n as number)).toBeNull();
    }
  });

  it("donne la ligne : gardien, defense (2 a 5), milieu (6, 8, 10), attaque (7, 9, 11)", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ligneDuNumero(n))).toEqual([
      "GB",
      "DEF",
      "DEF",
      "DEF",
      "DEF",
      "MIL",
      "ATT",
      "MIL",
      "ATT",
      "MIL",
      "ATT",
    ]);
  });

  it("poste de fiche, dans le vocabulaire de l'effectif (DC pour 4 et 5, MD pour 6, AT pour 9)", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => posteFiche(n))).toEqual([
      "GB",
      "DD",
      "DG",
      "DC",
      "DC",
      "MD",
      "AG",
      "MC",
      "AT",
      "MO",
      "AD",
    ]);
  });
});

describe("poste d'apres tous les matchs", () => {
  it.each<[string, [number, number][], string | null]>([
    ["le plus joue l'emporte", [[1, 8], [15, 1]], "GB"], // prettier-ignore
    ["meme si le numero de remplacant est le plus porte", [[14, 9], [8, 2]], "MC"], // prettier-ignore
    ["les deux axiaux s'additionnent", [[4, 3], [5, 3], [6, 4]], "DC"], // prettier-ignore
    ["un joueur de champ passe par le 16 n'est pas gardien", [[16, 5], [9, 2]], "AT"], // prettier-ignore
    ["le 16 seul : gardien remplacant", [[16, 2], [13, 4]], "GB"], // prettier-ignore
    ["que des numeros de remplacant : on ne sait pas", [[12, 3], [14, 6]], null], // prettier-ignore
    ["aucun numero", [], null],
  ])("%s", (_titre, numeros, attendu) => expect(posteDepuisMatchs(numeros)).toBe(attendu));

  it("relit les numeros de la fiche", () => {
    expect(lireNumeros("1 (8) / 15 (1)")).toEqual([[1, 8], [15, 1]]); // prettier-ignore
    expect(lireNumeros("GB (0)")).toEqual([]);
    expect(lireNumeros(null)).toEqual([]);
    const debut = Date.now(); // un texte hostile ne bloque pas l'API
    expect(lireNumeros("1".repeat(200_000))).toEqual([]);
    expect(Date.now() - debut).toBeLessThan(500);
  });

  it("le poste vient du staff : marque a la main, ou impossible a tirer de ses numeros", () => {
    expect(posteDuStaff("MC", true, [8])).toBe(true);
    expect(posteDuStaff("DC", false, [1, 15])).toBe(true);
    expect(posteDuStaff("MIL", false, [1, 15])).toBe(false);
    expect(posteDuStaff("MC", false, [1, 8])).toBe(false);
    expect(posteDuStaff(null, true, [1])).toBe(false);
  });
});
