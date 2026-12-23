import { describe, expect, it } from "vitest";

import { equipesCochees, etapeDeReprise, etapeMax, lireEtape, prenomNom, type EquipeAccueil, type EtatAccueil } from "@/features/accueil/lib/accueil";

const club = { id: "c", nom: "Club", couleur: "#112233", couleur2: null, feuilles: 3 };
const etat = (x: Partial<EtatAccueil> = {}): EtatAccueil => ({ club: null, feuilles: 0, clubs: [], equipes: [], ...x });
const equipe = (id: string, suivie: boolean): EquipeAccueil => ({ id, nom: id, saison: null, feuilles: 1, joueurs: 11, suivie });

describe("accueil d'un nouveau club", () => {
  it("une etape ne s'ouvre qu'une fois la precedente faite", () => {
    expect(etapeMax(etat())).toBe(0);
    expect(etapeMax(etat({ feuilles: 2 }))).toBe(1);
    expect(etapeMax(etat({ club }))).toBe(4);
  });

  it("reprend a l'etape gardee si elle est ouverte, sinon a la premiere qui reste", () => {
    expect(etapeDeReprise(etat(), 3)).toBe(0);
    expect(etapeDeReprise(etat({ feuilles: 2 }), null)).toBe(1);
    expect(etapeDeReprise(etat({ feuilles: 2 }), 0)).toBe(0);
    expect(etapeDeReprise(etat({ club }), 3)).toBe(3);
    expect(etapeDeReprise(etat({ club }), 1)).toBe(2); // le club vient d'etre choisi
  });

  it.each([[null, null], ["", null], ["x", null], ["1.5", null], ["-1", null], ["9", null], ["0", 0], ["4", 4]])("etape gardee %j : %j", (brut, attendu) => {
    expect(lireEtape(brut)).toBe(attendu);
  });

  it("coche tout au depart, puis seulement ce qui est suivi", () => {
    expect([...equipesCochees([equipe("a", false), equipe("b", false)])]).toEqual(["a", "b"]);
    expect([...equipesCochees([equipe("a", true), equipe("b", false)])]).toEqual(["a"]);
  });

  it("separe le prenom du nom", () => {
    expect(prenomNom("  Dominique   Ferrer ")).toEqual({ prenom: "Dominique", nom: "Ferrer" });
    expect(prenomNom("Lou de la Tour")).toEqual({ prenom: "Lou", nom: "de la Tour" });
    expect(prenomNom("Dominique")).toBeNull();
    expect(prenomNom("")).toBeNull();
  });
});
