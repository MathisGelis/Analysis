import { describe, expect, it } from "vitest";

import type { ElementSchema } from "@/features/exercices/lib/exercice-types";
import { ajouter, deplacer, MAX_ELEMENTS, nouvelElement, nouvelleFleche, orienter, recolorer, remplacer, retirer } from "@/features/exercices/lib/edition-schema";

const o = { couleur: "rouge", angle: 90 } as const;

describe("nouvelElement", () => {
  it("un joueur prend la couleur choisie, un but l'orientation choisie", () => {
    expect(nouvelElement("joueur", 10, 20, o)).toEqual({ t: "joueur", x: 10, y: 20, couleur: "rouge" });
    expect(nouvelElement("but", 10, 20, o)).toEqual({ t: "but", x: 10, y: 20, angle: 90 });
    expect(nouvelElement("echelle", 10, 20, { ...o, angle: 45 })).toEqual({ t: "echelle", x: 10, y: 20, angle: 45 });
    expect(nouvelElement("plot", 10, 20, o)).toEqual({ t: "plot", x: 10, y: 20 });
  });

  it("garde l'element dans le terrain et arrondit", () => {
    expect(nouvelElement("plot", -5, 999, o)).toEqual({ t: "plot", x: 0, y: 260 });
    expect(nouvelElement("plot", 10.6, 20.4, o)).toEqual({ t: "plot", x: 11, y: 20 });
  });

  it("une fleche a deux extremites", () => {
    expect(nouvelleFleche("passe", [1, 2], [500, 3])).toEqual({ t: "passe", x: 1, y: 2, x2: 400, y2: 3 });
  });
});

describe("modifier la liste", () => {
  const base: ElementSchema[] = [{ t: "joueur", x: 1, y: 1, couleur: "bleu" }, { t: "but", x: 5, y: 5, angle: 0 }, { t: "plot", x: 9, y: 9 }];

  it("ajoute et retire sans toucher la liste d'origine", () => {
    const plus = ajouter(base, { t: "ballon", x: 2, y: 2 });
    expect(plus).toHaveLength(4);
    expect(base).toHaveLength(3);
    expect(retirer(plus, 0).map((e) => e.t)).toEqual(["but", "plot", "ballon"]);
  });

  it(`n'ajoute plus rien au-dela de ${MAX_ELEMENTS} elements`, () => {
    const pleine = Array.from({ length: MAX_ELEMENTS }, () => ({ t: "plot", x: 1, y: 1 }) as ElementSchema);
    expect(ajouter(pleine, { t: "plot", x: 2, y: 2 })).toHaveLength(MAX_ELEMENTS);
  });

  it("change la couleur d'un joueur seulement", () => {
    expect((recolorer(base, 0, "vert")[0] as { couleur: string }).couleur).toBe("vert");
    expect(recolorer(base, 2, "vert")[2]).toEqual(base[2]); // un plot n'a pas de couleur
  });

  it("change l'orientation d'un but seulement", () => {
    expect((orienter(base, 1, 135)[1] as { angle: number }).angle).toBe(135);
    expect(orienter(base, 0, 135)[0]).toEqual(base[0]); // un joueur n'a pas d'orientation
  });

  it("remplace un element", () => {
    expect(remplacer(base, 2, { t: "cerceau", x: 3, y: 3 })[2]).toEqual({ t: "cerceau", x: 3, y: 3 });
  });
});

describe("deplacer", () => {
  it("decale un element et le retient dans le terrain", () => {
    expect(deplacer({ t: "plot", x: 10, y: 10 }, 5, -3)).toEqual({ t: "plot", x: 15, y: 7 });
    expect(deplacer({ t: "plot", x: 10, y: 10 }, -50, 1000)).toEqual({ t: "plot", x: 0, y: 260 });
  });

  it("deplace une fleche en entier, sans la deformer au bord du terrain", () => {
    const f: ElementSchema = { t: "passe", x: 10, y: 10, x2: 110, y2: 60 };
    expect(deplacer(f, 20, 5)).toEqual({ t: "passe", x: 30, y: 15, x2: 130, y2: 65 });
    // A gauche, le decalage est limite par l'extremite la plus proche du bord : la longueur est conservee.
    expect(deplacer(f, -50, 0)).toEqual({ t: "passe", x: 0, y: 10, x2: 100, y2: 60 });
  });
});
