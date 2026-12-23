import { describe, expect, it } from "vitest";

import { etapeOuverte, etapesDemo } from "@/features/club-demo/lib/etapes";
import { modeDemo } from "@/features/club-demo/lib/mode";

const etapes = etapesDemo({ prochainMatchId: "m1", adversaireId: "c1" });

describe("fil du rendez-vous", () => {
  it("six etapes en moins de dix minutes, dans l'ordre, chacune avec sa page et sa phrase", () => {
    expect(etapes).toHaveLength(6);
    const minutes = etapes.map((e) => e.minute);
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
    expect(Math.max(...minutes)).toBeLessThan(10);
    expect(etapes.every((e) => e.href.startsWith("/") && e.aDire.length > 20)).toBe(true);
  });
  it("reconnait la page ouverte", () => {
    expect(etapeOuverte(etapes, "/classement")?.id).toBe("classement");
    expect(etapeOuverte(etapes, "/matchs/m1/direct")?.id).toBe("direct");
    expect(etapeOuverte(etapes, "/matchs/m2/direct")).toBeNull();
    expect(etapeOuverte(etapes, "/")).toBeNull();
  });
});

describe("mode demonstration", () => {
  it.each([[undefined, false], ["", false], ["1", false], ["false", false], ["true", true]])("MODE_DEMO=%j : %s", (v, attendu) => {
    expect(modeDemo({ MODE_DEMO: v })).toBe(attendu);
  });
});
