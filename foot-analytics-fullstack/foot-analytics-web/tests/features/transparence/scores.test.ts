// Le registre des scores : chaque entree doit etre complete (c'est ce que la page publique et les boutons « i » affichent).
import { describe, expect, it } from "vitest";

import { LIBELLE_PROVENANCE, SCORES, scoreParId } from "@/features/transparence/lib/scores";

describe("registre des scores", () => {
  it("a des identifiants uniques", () => {
    const ids = SCORES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(SCORES.map((s) => [s.id, s] as const))("%s : provenance, explication, methode et limites renseignees", (_id, s) => {
    expect(Object.keys(LIBELLE_PROVENANCE)).toContain(s.provenance);
    expect(s.libelle.trim().length).toBeGreaterThan(2);
    for (const champ of [s.explication, s.methode, s.limites]) expect(champ.trim().length).toBeGreaterThan(10);
  });

  it("couvre les chiffres calcules affiches", () => {
    for (const id of ["fatigue", "acwr", "note", "discipline", "xg", "buts-moins-xg", "compo-probable", "systeme-probable", "projection", "comparateur"]) {
      expect(scoreParId(id).provenance).toBe("estimation");
    }
  });

  it("refuse un identifiant inconnu", () => {
    expect(() => scoreParId("inconnu")).toThrow();
  });
});
