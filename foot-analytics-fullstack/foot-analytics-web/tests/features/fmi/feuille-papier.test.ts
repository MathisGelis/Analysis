import { describe, expect, it } from "vitest";

import { avertissements, erreursBloquantes, formulaireVide, versCorps } from "@/features/fmi/lib/feuille-papier";

function complet() {
  const f = formulaireVide();
  Object.assign(f, {
    numeroMatch: "99123456", date: "2026-01-18", equipeRecevante: "FC Alpha", equipeVisiteuse: "AS Beta", scoreRecevant: "2", scoreVisiteur: "1",
  });
  for (const cote of [f.recevante, f.visiteuse]) {
    cote.forEach((l, i) => { l.nom = `JOUEUR${i + 1}`; l.prenom = "Test"; });
    cote[0].capitaine = true;
  }
  f.officiels[0].nomComplet = "ARBITRE Synth";
  return f;
}

describe("feuille papier", () => {
  it("un formulaire vide a 14 lignes par equipe numerotees de 1 a 14", () => {
    const f = formulaireVide();
    expect(f.recevante).toHaveLength(14);
    expect(f.visiteuse[13].numero).toBe("14");
    expect(erreursBloquantes(f).length).toBeGreaterThan(0);
  });

  it("un formulaire complet n'a ni erreur ni avertissement", () => {
    const f = complet();
    expect(erreursBloquantes(f)).toEqual([]);
    expect(avertissements(f)).toEqual([]);
  });

  it("signale moins de onze joueurs, un numero en double et l'absence de capitaine", () => {
    const f = complet();
    f.recevante.slice(8).forEach((l) => { l.nom = ""; });
    f.visiteuse[1].numero = "1";
    f.visiteuse[0].capitaine = false;
    const w = avertissements(f).join("|");
    expect(w).toContain("moins de onze");
    expect(w).toContain("même numéro");
    expect(w).toContain("capitaine");
  });

  it("refuse une licence invalide et un score hors limites", () => {
    const f = complet();
    f.recevante[0].licence = "12";
    f.scoreVisiteur = "100";
    const e = erreursBloquantes(f).join("|");
    expect(e).toContain("Licence invalide");
    expect(e).toContain("Score visiteur");
  });

  it("le corps ignore les lignes vides, garde la position titulaire et le fait « blesse » sans type", () => {
    const f = complet();
    f.recevante[11].nom = "";
    f.recevante[12].carton = "rouge";
    f.recevante[12].minute = "80";
    f.recevante[3].blesse = true;
    const c = versCorps(f);
    expect(c.compoRecevante).toHaveLength(13);
    expect(c.compoRecevante[0].titulaire).toBe(true);
    expect(c.compoRecevante[11]).toMatchObject({ titulaire: false, carton: "rouge", minuteCarton: 80 });
    expect(c.compoRecevante[3].blesse).toBe(true);
    expect(c.scoreRecevant).toBe(2);
    expect(c.officiels).toHaveLength(1);
    expect(JSON.stringify(c)).not.toMatch(/gravite|type_blessure/);
  });
});
