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
  /** Les numeros portes, du plus ancien match au plus recent. */
  const matchs = (...numeros: number[]) => numeros.map((numero, i) => ({ numero, date: i }));
  const fois = (n: number, numero: number) => Array<number>(n).fill(numero);

  it.each<[string, number[], string | null]>([
    ["le plus joue l'emporte", [...fois(8, 1), 15], "GB"],
    ["un seul match recent ailleurs ne suffit pas", [...fois(8, 1), 9], "GB"],
    ["les numeros de remplacant ne comptent jamais", [8, 8, ...fois(9, 14)], "MC"],
    ["les deux axiaux s'additionnent", [4, 6, 5, 6, 4, 5], "DC"],
    ["un changement de poste recent finit par l'emporter", [...fois(8, 7), ...fois(5, 2)], "DD"],
    ["les memes matchs dans l'autre sens : l'ancien poste ne revient pas", [...fois(5, 2), ...fois(8, 7)], "AG"],
    ["a egalite de matchs, le plus recent", [2, 7], "AG"],
    ["le 16 est un remplacant comme les autres", [16, 16, 13], null],
    ["le 16 n'efface pas un vrai poste", [9, ...fois(5, 16)], "AT"],
    ["aucun numero", [], null],
  ])("%s", (_titre, numeros, attendu) => expect(posteDepuisMatchs(matchs(...numeros))).toBe(attendu));

  it("l'ordre de lecture ne compte pas, et un match sans date est le plus ancien", () => {
    expect(posteDepuisMatchs(matchs(...fois(8, 7), ...fois(5, 2)).reverse())).toBe("DD");
    expect(
      posteDepuisMatchs([
        { numero: 7, date: null },
        { numero: 2, date: 5 },
        { numero: null, date: 9 },
      ]),
    ).toBe("DD");
  });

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
