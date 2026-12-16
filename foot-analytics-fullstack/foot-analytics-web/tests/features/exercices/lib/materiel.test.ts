import { describe, expect, it } from "vitest";

import type { ElementSchema } from "@/features/exercices/lib/exercice-types";
import { compterMateriel, fusionnerExtras, fusionnerMateriel, libelleMateriel, lignesMateriel, texteMateriel } from "@/features/exercices/lib/materiel";

const j = (couleur: "bleu" | "jaune" | "rouge"): ElementSchema => ({ t: "joueur", x: 1, y: 1, couleur });

describe("compterMateriel", () => {
  it("compte chaque piece dessinee, un joueur valant une chasuble de sa couleur", () => {
    const c = compterMateriel([
      j("bleu"), j("bleu"), j("jaune"),
      { t: "plot", x: 1, y: 1 }, { t: "plot", x: 2, y: 2 },
      { t: "but", x: 1, y: 1, angle: 90 }, { t: "ballon", x: 1, y: 1 }, { t: "echelle", x: 1, y: 1, angle: 0 },
    ]);
    expect(c).toEqual({ "chasuble:bleu": 2, "chasuble:jaune": 1, plot: 2, but: 1, ballon: 1, echelle: 1 });
  });

  it("ne compte pas les fleches (passes et courses ne sont pas du materiel)", () => {
    expect(compterMateriel([{ t: "passe", x: 1, y: 1, x2: 5, y2: 5 }, { t: "course", x: 1, y: 1, x2: 5, y2: 5 }])).toEqual({});
  });

  it("un schema vide ne demande rien", () => {
    expect(compterMateriel([])).toEqual({});
  });
});

describe("fusionnerMateriel", () => {
  const a = { plot: 4, ballon: 2, "chasuble:bleu": 5 };
  const b = { plot: 12, but: 1, "chasuble:bleu": 3 };

  it("ateliers l'un apres l'autre : le maximum de chaque piece (on reutilise le meme materiel)", () => {
    expect(fusionnerMateriel([a, b], false)).toEqual({ plot: 12, ballon: 2, but: 1, "chasuble:bleu": 5 });
  });

  it("ateliers montes en meme temps : la somme", () => {
    expect(fusionnerMateriel([a, b], true)).toEqual({ plot: 16, ballon: 2, but: 1, "chasuble:bleu": 8 });
  });

  it("rien a fusionner", () => {
    expect(fusionnerMateriel([], true)).toEqual({});
  });
});

describe("libelles", () => {
  it("accorde le singulier, le pluriel et la couleur des chasubles", () => {
    expect(libelleMateriel("plot", 1)).toEqual({ quantite: 1, texte: "plot" });
    expect(libelleMateriel("plot", 4)).toEqual({ quantite: 4, texte: "plots" });
    expect(libelleMateriel("cerceau", 3).texte).toBe("cerceaux");
    expect(libelleMateriel("minibut", 2).texte).toBe("mini-buts");
    expect(libelleMateriel("chasuble:bleu", 1).texte).toBe("chasuble bleu");
    expect(libelleMateriel("chasuble:jaune", 5).texte).toBe("chasubles jaunes");
    expect(libelleMateriel("chasuble:blanc", 2).texte).toBe("chasubles blanches");
  });

  it("liste le materiel de terrain d'abord, les chasubles ensuite, puis les ajouts a la main", () => {
    const l = lignesMateriel({ "chasuble:rouge": 2, plot: 4, but: 1, "chasuble:bleu": 3 }, ["Chronomètre"]);
    expect(l.map((x) => x.cle)).toEqual(["but", "plot", "chasuble:bleu", "chasuble:rouge", "extra:Chronomètre"]);
    expect(l[4].quantite).toBeNull();
  });

  it("texte copiable de la liste", () => {
    expect(texteMateriel({ ballon: 2, plot: 4, "chasuble:jaune": 5 }, ["Chronomètre"])).toBe("2 ballons, 4 plots, 5 chasubles jaunes, Chronomètre");
    expect(texteMateriel({}, [])).toBe("");
  });

  it("fusionne les ajouts a la main sans doublon", () => {
    expect(fusionnerExtras([["Sifflet", "Bidons"], ["Sifflet"]])).toEqual(["Sifflet", "Bidons"]);
  });
});
