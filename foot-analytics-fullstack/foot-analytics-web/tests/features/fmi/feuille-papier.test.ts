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

import { analyserTexte, appliquerLecture } from "@/features/fmi/lib/ocr-feuille";

describe("lecture de la photo", () => {
  const texte = [
    "Match n° 99123456 Date 18/01/2026 15h00",
    "FC Synthetique Alpha - AS Synthetique Beta 2-1",
    "1 700001 MARTEL Alpha",
    "2 700002 DURAND Beta",
    "ligne sans rapport",
    "3 700003 LEROY",
  ].join("\n");

  it("reconnait numero, date, heure, score et lignes de joueur", () => {
    const l = analyserTexte(texte);
    expect(l.champs).toMatchObject({ numeroMatch: "99123456", date: "2026-01-18", heure: "15:00", scoreRecevant: "2", scoreVisiteur: "1" });
    expect(l.nbJoueurs).toBe(3);
    expect(l.recevante[0]).toMatchObject({ numero: "1", licence: "700001", nom: "MARTEL", prenom: "Alpha" });
  });

  it("ne remplit que ce qui est reconnu, sans ecraser la saisie", () => {
    const f = formulaireVide();
    f.numeroMatch = "11111111";
    f.recevante[0].nom = "DEJA";
    const r = appliquerLecture(f, analyserTexte(texte));
    expect(r.numeroMatch).toBe("11111111");
    expect(r.recevante[0].nom).toBe("DEJA");
    expect(r.recevante[1].nom).toBe("DURAND");
    expect(r.equipeRecevante).toBe("");
  });

  it("un texte vide ne donne rien", () => {
    const l = analyserTexte("");
    expect(l.nbJoueurs).toBe(0);
    expect(l.champs).toEqual({});
  });
});
