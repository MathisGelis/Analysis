import { formesDuNom, retirerNom, retirerNomDe } from "@/features/droits/retirer-nom";

describe("retirerNom", () => {
  const formes = formesDuNom("Dupont", "Léa");

  it("retire « Prénom NOM » et « NOM Prénom », sans casse ni accents", () => {
    expect(retirerNom("Bon match de Léa Dupont, et DUPONT lea au milieu.", formes)).toEqual({
      texte: "Bon match de Anonyme, et Anonyme au milieu.",
      nombre: 2,
    });
    expect(retirerNom("lea dupont", formes).texte).toBe("Anonyme");
  });

  it("seulement en mots entiers : un homonyme proche reste intact", () => {
    expect(retirerNom("Léa Dupontel a marqué ; Aléa Dupont aussi", formes).nombre).toBe(0);
  });

  it("un nom de famille seul n'est pas retiré (exception documentée)", () => {
    expect(retirerNom("Dupont a bien défendu", formes)).toEqual({ texte: "Dupont a bien défendu", nombre: 0 });
  });

  it("espaces multiples ou insécables, lettres sans décomposition (ø, ł)", () => {
    expect(retirerNom("Léa  Dupont et Léa\u00a0Dupont", formes).texte).toBe("Anonyme et Anonyme");
    expect(retirerNom("Søren Łukasz joue", formesDuNom("Lukasz", "Soren")).texte).toBe("Anonyme joue");
  });

  it("sans prénom, aucune forme : rien n'est retiré", () => {
    expect(formesDuNom("Dupont", null)).toEqual([]);
    expect(retirerNom("Dupont", [])).toEqual({ texte: "Dupont", nombre: 0 });
  });

  it("garde le reste du texte, accents compris, et traite les valeurs JSON imbriquées", () => {
    const r = retirerNomDe({ a: ["Léa Dupont est blessée", "RAS"], b: { c: "Dupont Léa", n: 3 }, d: null }, formes);
    expect(r.valeur).toEqual({ a: ["Anonyme est blessée", "RAS"], b: { c: "Anonyme", n: 3 }, d: null });
    expect(r.nombre).toBe(2);
  });
});
