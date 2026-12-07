import {
  croiserSegments,
  estFormationInventee,
  FORMATION_LOSANGE,
  formationDepuisLibelle,
  formationValide,
  libelleFormation,
  normaliserFormation,
  ObservationSysteme,
  predireSysteme,
  refusSaisieDispositifs,
  segmentsDeSysteme,
  systemesRenseignes,
} from "@/features/matchs/systeme";

describe("formationValide / normaliserFormation", () => {
  it.each(["4-4-2", "4-2-3-1", "3-5-2", "5-3-2", "4-1-4-1", "4-3-3"])("%s est valide", (f) => expect(formationValide(f)).toBe(true));
  it.each(["4-4-3", "4-4", "abc", "", null, "4-4-2-1-1-1", "0-5-5", "7-2-1"])("%s est invalide", (f) =>
    expect(formationValide(f as string)).toBe(false),
  );

  it("normalise la saisie : espaces et tirets typographiques, vide -> null", () => {
    expect(normaliserFormation(" 4 - 3 - 3 ")).toBe("4-3-3");
    expect(normaliserFormation("4–2–3–1")).toBe("4-2-3-1");
    expect(normaliserFormation("   ")).toBeNull();
    expect(normaliserFormation(null)).toBeNull();
    expect(normaliserFormation("n'importe quoi")).toBe("n'importequoi");
  });
});

describe("couple invente par l'ancien import", () => {
  it("est reconnu, et ecarte des systemes renseignes", () => {
    const invente = { formationDom: "4-4-2", formationExt: "4-2-3-1" };
    expect(estFormationInventee(invente)).toBe(true);
    expect(systemesRenseignes(invente)).toEqual({ dom: null, ext: null });
  });

  it("un systeme saisi, meme identique a l'un des deux, est garde tant que le couple n'est pas complet", () => {
    expect(systemesRenseignes({ formationDom: "4-4-2", formationExt: "3-5-2" })).toEqual({ dom: "4-4-2", ext: "3-5-2" });
    expect(systemesRenseignes({ formationDom: "4-4-2", formationExt: null })).toEqual({ dom: "4-4-2", ext: null });
    expect(estFormationInventee({ formationDom: "4-2-3-1", formationExt: "4-4-2" })).toBe(false);
  });

  it("le même couple saisi par le staff (drapeau) est une observation : gardé, jamais effacé", () => {
    const saisi = { formationDom: "4-4-2", formationExt: "4-2-3-1", dispositifsSaisis: true };
    expect(estFormationInventee(saisi)).toBe(false);
    expect(systemesRenseignes(saisi)).toEqual({ dom: "4-4-2", ext: "4-2-3-1" });
    expect(estFormationInventee({ ...saisi, dispositifsSaisis: false })).toBe(true); // un import ancien, jamais saisi : toujours ecarte
  });

  it("valeur illisible : ecartee", () => {
    expect(systemesRenseignes({ formationDom: "?", formationExt: "4-3-3" })).toEqual({ dom: null, ext: "4-3-3" });
  });
});

describe("predireSysteme", () => {
  const obs = (...l: [string, string][]): ObservationSysteme[] => l.map(([date, systeme]) => ({ date, systeme }));

  it("aucune observation (ou illisibles) : pas de prediction, jamais une valeur par defaut", () => {
    expect(predireSysteme([])).toBeNull();
    expect(predireSysteme(obs(["01/09/2025", "n/a"]))).toBeNull();
  });

  it("un seul match renseigne : ce systeme, fiabilite faible", () => {
    expect(predireSysteme(obs(["01/09/2025", "4-3-3"]))).toEqual({
      systeme: "4-3-3",
      confiance: 100,
      observations: 1,
      fiabilite: "faible",
      alternatives: [],
    });
  });

  it("le systeme le plus frequent gagne, les matchs recents pesant plus", () => {
    const p = predireSysteme(
      obs(["07/09/2025", "4-4-2"], ["14/09/2025", "4-4-2"], ["21/09/2025", "4-4-2"], ["05/10/2025", "4-3-3"], ["12/10/2025", "4-3-3"]),
    )!;
    // poids : 4-3-3 = 5 + 4 = 9 ; 4-4-2 = 3 + 2 + 1 = 6 -> les deux derniers matchs l'emportent.
    expect(p).toMatchObject({ systeme: "4-3-3", confiance: 60, observations: 5, fiabilite: "bonne" });
    expect(p.alternatives).toEqual([{ systeme: "4-4-2", poids: 40 }]);
  });

  it("dates comparees comme des dates (2026 apres 2025), pas comme des chaines", () => {
    const p = predireSysteme(obs(["22/11/2025", "4-4-2"], ["06/09/2026", "3-5-2"]))!;
    expect(p.systeme).toBe("3-5-2"); // "06/09/2026" < "22/11/2025" comme chaine
  });

  it("deux matchs, deux systemes : le plus recent pese plus", () => {
    const p = predireSysteme(obs(["01/10/2025", "4-4-2"], ["02/10/2025", "4-3-3"]))!;
    expect(p).toMatchObject({ systeme: "4-3-3", confiance: 67 });
    expect(p.alternatives).toEqual([{ systeme: "4-4-2", poids: 33 }]);
  });

  it("egalite parfaite de poids : le systeme du match le plus recent", () => {
    // 4 matchs : poids 4, 3, 2, 1 -> A (recent) = 4 + 1 = 5 contre B = 3 + 2 = 5.
    const p = predireSysteme(obs(["04/10/2025", "4-3-3"], ["03/10/2025", "4-4-2"], ["02/10/2025", "4-4-2"], ["01/10/2025", "4-3-3"]))!;
    expect(p.systeme).toBe("4-3-3");
    expect(p.confiance).toBe(50);
  });

  it("seules les `fenetre` dernieres observations comptent", () => {
    const anciennes = Array.from({ length: 6 }, (_, i) => [`0${i + 1}/09/2025`, "4-4-2"] as [string, string]);
    const p = predireSysteme(obs(...anciennes, ["01/11/2025", "3-5-2"], ["08/11/2025", "3-5-2"]), 3)!;
    expect(p).toMatchObject({ systeme: "3-5-2", observations: 3 });
  });

  it("fiabilite selon le nombre de matchs : faible, moyenne, bonne", () => {
    const n = (k: number) =>
      predireSysteme(Array.from({ length: k }, (_, i) => ({ date: `0${i + 1}/09/2025`, systeme: "4-4-2" })))!.fiabilite;
    expect([n(1), n(2), n(3), n(4), n(5), n(8)]).toEqual(["faible", "faible", "moyenne", "moyenne", "bonne", "bonne"]);
  });
});

describe("refusSaisieDispositifs : qui peut saisir un dispositif", () => {
  const vide = { formationDom: null, formationExt: null };

  it("celui qui gere le match (libre) fait ce qu'il veut : renseigner, corriger, effacer", () => {
    expect(
      refusSaisieDispositifs({ formationDom: "4-3-3", formationExt: "4-4-2" }, { formationDom: "3-5-2", formationExt: "" }, true),
    ).toBeNull();
  });

  it("les autres peuvent renseigner un dispositif encore vide, d'un cote ou des deux", () => {
    expect(refusSaisieDispositifs(vide, { formationDom: "4-3-3" }, false)).toBeNull();
    expect(refusSaisieDispositifs(vide, { formationDom: "4-3-3", formationExt: "4-4-2" }, false)).toBeNull();
    expect(refusSaisieDispositifs(vide, { formationDom: "" }, false)).toBeNull(); // effacer du vide : rien a perdre
  });

  it("ils ne corrigent ni n'effacent un dispositif deja saisi, et la raison dit lequel", () => {
    const saisi = { formationDom: "4-3-3", formationExt: null };
    expect(refusSaisieDispositifs(saisi, { formationDom: "4-4-2" }, false)).toMatch(/recevante.*deja renseigne \(4-3-3\)/);
    expect(refusSaisieDispositifs(saisi, { formationDom: "" }, false)).toMatch(/recevante/);
    expect(refusSaisieDispositifs({ formationDom: null, formationExt: "3-5-2" }, { formationExt: "4-4-2" }, false)).toMatch(
      /visiteuse.*\(3-5-2\)/,
    );
  });

  it("redire la meme valeur n'est pas une correction ; un cote non touche n'est pas juge", () => {
    expect(refusSaisieDispositifs({ formationDom: "4-3-3", formationExt: "3-5-2" }, { formationDom: " 4 - 3 - 3 " }, false)).toBeNull();
    expect(refusSaisieDispositifs({ formationDom: "4-3-3", formationExt: null }, { formationExt: "4-4-2" }, false)).toBeNull();
  });

  it("le couple invente par l'ancien import compte pour vide : on peut le remplacer", () => {
    expect(
      refusSaisieDispositifs({ formationDom: "4-4-2", formationExt: "4-2-3-1" }, { formationDom: "4-3-3", formationExt: "5-3-2" }, false),
    ).toBeNull();
  });
});

describe("4-4-2 losange et changements de systeme", () => {
  it("le losange est un dispositif valide (4-1-2-1-2) avec son libelle", () => {
    expect(formationValide(FORMATION_LOSANGE)).toBe(true);
    expect(libelleFormation(FORMATION_LOSANGE)).toBe("4-4-2 losange");
    expect(libelleFormation("4-3-3")).toBe("4-3-3");
    expect(formationDepuisLibelle("4-4-2 losange")).toBe(FORMATION_LOSANGE);
    expect(formationDepuisLibelle("4-3-3")).toBe("4-3-3");
  });

  it("les segments : coup d'envoi puis chaque changement, poids = part du match, le dernier va jusqu'au bout", () => {
    const s = segmentsDeSysteme(
      "4-2-3-1",
      [
        { minute: 64, formation: "4-1-2-1-2" },
        { minute: 30, formation: "4-4-2" },
      ],
      90,
    );
    expect(s.map((x) => [x.formation, x.debut, x.poids])).toEqual([
      ["4-2-3-1", 0, 30 / 90],
      ["4-4-2", 30, 34 / 90],
      ["4-1-2-1-2", 64, 26 / 90],
    ]);
    expect(s.reduce((t, x) => t + x.poids, 0)).toBeCloseTo(1, 6);
    expect(s[2].fin).toBe(Number.POSITIVE_INFINITY);
  });

  it("sans dispositif au coup d'envoi, seule la partie renseignee compte ; un dispositif illisible est ecarte", () => {
    expect(segmentsDeSysteme(null, [{ minute: 45, formation: "4-3-3" }], 90).map((x) => [x.formation, x.poids])).toEqual([["4-3-3", 0.5]]);
    expect(segmentsDeSysteme(null, [], 90)).toEqual([]);
    expect(segmentsDeSysteme("4-3-3", [{ minute: 50, formation: "n'importe quoi" }], 90).map((x) => x.formation)).toEqual(["4-3-3"]);
  });

  it("les couples de dispositifs tenus en meme temps", () => {
    const adv = segmentsDeSysteme("4-4-2", [{ minute: 45, formation: "4-1-2-1-2" }], 90),
      nous = segmentsDeSysteme("4-3-3", [{ minute: 60, formation: "4-4-2" }], 90);
    const c = croiserSegments(adv, nous, 90);
    expect(c.map((x) => [x.adverse, x.nous, +x.poids.toFixed(3)])).toEqual([
      ["4-4-2", "4-3-3", 0.5],
      ["4-1-2-1-2", "4-3-3", 0.167],
      ["4-1-2-1-2", "4-4-2", 0.333],
    ]);
  });
});
