import { describe, expect, it } from "vitest";

import { resultatsDuClub, type MatchResultat } from "@/features/classement/lib/resultats-club";

const m = (id: string, dom: string, ext: string, sd: number | null, se: number | null, date: string | null, statut = "joue"): MatchResultat =>
  ({ id, clubDom: dom, clubExt: ext, scoreDom: sd, scoreExt: se, date, statut }) as MatchResultat;

const MATCHS = [
  m("m1", "A", "B", 3, 0, "2026-09-06"),
  m("m2", "C", "A", 1, 1, "2026-09-13"),
  m("m3", "A", "D", 2, 1, "2026-09-20"),
  m("m4", "E", "A", 2, 0, "2026-09-27"),
  m("m5", "F", "A", 0, 4, "2026-10-04"),
  m("m6", "A", "G", 0, 0, "2026-10-11", "prevu"),
  m("m7", "B", "C", 1, 0, "2026-10-11"),
];

describe("resultatsDuClub", () => {
  it("les victoires du club, a domicile comme a l'exterieur, le plus recent d'abord", () => {
    const v = resultatsDuClub("A", MATCHS, "v");
    expect(v.map((r) => [r.matchId, r.adversaireId, r.pour, r.contre])).toEqual([
      ["m5", "F", 4, 0],
      ["m3", "D", 2, 1],
      ["m1", "B", 3, 0],
    ]);
  });

  it("le score est toujours du point de vue du club (marques puis encaisses)", () => {
    expect(resultatsDuClub("A", MATCHS, "n")).toEqual([{ matchId: "m2", adversaireId: "C", pour: 1, contre: 1, type: "n" }]);
    expect(resultatsDuClub("A", MATCHS, "d")).toEqual([{ matchId: "m4", adversaireId: "E", pour: 0, contre: 2, type: "d" }]);
    expect(resultatsDuClub("C", MATCHS, "d").map((r) => [r.matchId, r.pour, r.contre])).toEqual([["m7", 0, 1]]);
  });

  it("un match programme, annule, reporte ou sans score n'est jamais compte", () => {
    const autres = [
      m("p", "A", "B", 0, 0, "2026-11-01", "prevu"),
      m("a", "A", "B", 0, 0, "2026-11-02", "annule"),
      m("r", "A", "B", 0, 0, "2026-11-03", "reporte"),
      m("s", "A", "B", null, null, "2026-11-04"),
    ];
    for (const t of ["v", "n", "d"] as const) expect(resultatsDuClub("A", autres, t)).toEqual([]);
  });

  it("sans date : en dernier ; a date egale, ordre stable par identifiant", () => {
    const l = [m("z", "A", "B", 1, 0, null), m("b", "A", "C", 1, 0, "2026-01-01"), m("a", "A", "D", 1, 0, "2026-01-01")];
    expect(resultatsDuClub("A", l, "v").map((r) => r.matchId)).toEqual(["a", "b", "z"]);
  });

  it("un club sans match : liste vide", () => {
    expect(resultatsDuClub("Z", MATCHS, "v")).toEqual([]);
  });
});
