// The diagram of an exercise: what a client may send and what is stored.

import { BadRequestException } from "@nestjs/common";

import { MAX_ELEMENTS, validerSchema } from "@/features/exercices/schema-exercice";

describe("validerSchema", () => {
  it("accepts every kind of element and rounds the coordinates", () => {
    const r = validerSchema([
      { t: "joueur", x: 10.4, y: 20.6, couleur: "rouge" },
      { t: "plot", x: 0, y: 260 },
      { t: "but", x: 200, y: 24, angle: 135 },
      { t: "echelle", x: 5, y: 5 },
      { t: "passe", x: 1, y: 2, x2: 399.6, y2: 100 },
    ]);
    expect(r[0]).toEqual({ t: "joueur", x: 10, y: 21, couleur: "rouge" });
    expect(r[2]).toEqual({ t: "but", x: 200, y: 24, angle: 135 });
    expect(r[3]).toEqual({ t: "echelle", x: 5, y: 5, angle: 0 }); // orientation defaults to horizontal
    expect(r[4]).toEqual({ t: "passe", x: 1, y: 2, x2: 400, y2: 100 });
  });

  it("drops keys outside the model", () => {
    const [e] = validerSchema([{ t: "plot", x: 1, y: 2, script: "<img onerror=x>", __proto__: { admin: true } }]);
    expect(e).toEqual({ t: "plot", x: 1, y: 2 });
  });

  it("treats no diagram as an empty one", () => {
    expect(validerSchema(undefined)).toEqual([]);
    expect(validerSchema(null)).toEqual([]);
  });

  it.each([
    ["not a list", { t: "plot" }],
    ["unknown type", [{ t: "tank", x: 1, y: 1 }]],
    ["x out of the pitch", [{ t: "plot", x: 401, y: 1 }]],
    ["negative y", [{ t: "plot", x: 1, y: -1 }]],
    ["text as coordinate", [{ t: "plot", x: "1", y: 1 }]],
    ["NaN coordinate", [{ t: "plot", x: NaN, y: 1 }]],
    ["unknown colour", [{ t: "joueur", x: 1, y: 1, couleur: "rose" }]],
    ["unknown orientation", [{ t: "but", x: 1, y: 1, angle: 30 }]],
    ["arrow without an end", [{ t: "course", x: 1, y: 1 }]],
    ["element that is not an object", ["plot"]],
  ])("rejects %s", (_nom, brut) => {
    expect(() => validerSchema(brut)).toThrow(BadRequestException);
  });

  it(`rejects more than ${MAX_ELEMENTS} elements`, () => {
    const trop = Array.from({ length: MAX_ELEMENTS + 1 }, () => ({ t: "plot", x: 1, y: 1 }));
    expect(() => validerSchema(trop)).toThrow(BadRequestException);
    expect(validerSchema(trop.slice(1))).toHaveLength(MAX_ELEMENTS);
  });
});
