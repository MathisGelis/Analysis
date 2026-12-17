import { ageAu, categorieProtegee, estJoueurProtege, initiale, INSTANTANE_VIDE } from "@/features/acces/mineurs";
import { filtrerReponse } from "@/features/acces/visibilite";

const LE = new Date(Date.UTC(2026, 11, 17));

describe("joueurs de moins de 15 ans des autres clubs", () => {
  it("age revolu, formats ISO et francais, date illisible", () => {
    expect(ageAu("2011-12-17", LE)).toBe(15);
    expect(ageAu("2011-12-18", LE)).toBe(14);
    expect(ageAu("18/12/2011", LE)).toBe(14);
    expect(ageAu("n'importe quoi", LE)).toBeNull();
    expect(ageAu(null, LE)).toBeNull();
  });

  it("categories protegees : U15 et plus jeunes", () => {
    for (const c of ["U6", "U11", "U13", "U15", "u 15", "U-14"]) expect(categorieProtegee(c)).toBe(true);
    for (const c of ["U16", "U17", "U20", "Seniors", "Vétérans", "", null]) expect(categorieProtegee(c)).toBe(false);
  });

  it("reconnu par sa date de naissance (qui prime), sa fiche, sa licence ou son equipe", () => {
    const inst = { ids: new Set(["j1"]), licences: new Set(["L1"]), equipes: new Set(["e1"]) };
    expect(estJoueurProtege({ nom: "A", dateNaissance: "2014-01-01" }, INSTANTANE_VIDE, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", dateNaissance: "2000-01-01", id: "j1" }, inst, LE)).toBe(false);
    expect(estJoueurProtege({ nom: "A", id: "j1" }, inst, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", joueurId: "j1" }, inst, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", licence: "L1" }, inst, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", equipeId: "e1" }, inst, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", id: "autre" }, inst, LE)).toBe(false);
    expect(estJoueurProtege({ id: "j1" }, inst, LE)).toBe(false); // pas un joueur : pas de nom
  });

  it("initiale du nom", () => {
    expect(initiale("martin")).toBe("M.");
    expect(initiale("  ")).toBe("");
  });

  it("le filtre de reponse ne garde que prenom + initiale pour un autre club, rien ne change pour son propre club", () => {
    const corps = [
      { id: "j1", nom: "MARTIN", prenom: "Lucas", clubId: "autre", licence: "L1", dateNaissance: "2014-05-01" },
      { id: "j2", nom: "DURAND", prenom: "Luc", clubId: "moi", dateNaissance: "2014-05-01" },
      { id: "j3", nom: "GRAND", prenom: "Paul", clubId: "autre", dateNaissance: "1995-05-01" },
    ];
    const protege = (o: Record<string, unknown>) => estJoueurProtege(o, INSTANTANE_VIDE, LE);
    const [a, b, c] = filtrerReponse(corps, (club) => club === "moi", {}, 0, protege) as Record<string, unknown>[];
    expect(a).toMatchObject({ nom: "M.", prenom: "Lucas", licence: null, dateNaissance: null, moins15: true });
    expect(b).toMatchObject({ nom: "DURAND", dateNaissance: "2014-05-01" });
    expect(b.moins15).toBeUndefined();
    expect(c).toMatchObject({ nom: "GRAND", dateNaissance: null });
    expect(c.moins15).toBeUndefined();
  });
});
