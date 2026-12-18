import { describe, expect, it } from "vitest";

import { empiler, libelleRetour, precedente } from "@/features/shell/lib/historique";

describe("pile de navigation", () => {
  it("empile les pages, ignore un rechargement, depile un retour en arriere", () => {
    let pile = empiler([], "/effectif");
    pile = empiler(pile, "/recherche?saison=s1&poste=AT");
    pile = empiler(pile, "/joueur/j1");
    expect(pile).toEqual(["/effectif", "/recherche?saison=s1&poste=AT", "/joueur/j1"]);
    expect(empiler(pile, "/joueur/j1")).toEqual(pile); // rechargement
    expect(empiler(pile, "/recherche?saison=s1&poste=AT")).toEqual(["/effectif", "/recherche?saison=s1&poste=AT"]); // retour
  });

  it("garde au plus 30 pages", () => {
    let pile: string[] = [];
    for (let i = 0; i < 50; i++) pile = empiler(pile, `/joueur/${i}`);
    expect(pile).toHaveLength(30);
    expect(pile[29]).toBe("/joueur/49");
  });

  it("la page precedente est celle d'ou l'on vient, jamais la page courante", () => {
    const pile = ["/effectif", "/recherche?saison=s1", "/joueur/j1"];
    expect(precedente(pile, "/joueur/j1")).toBe("/recherche?saison=s1"); // pile deja a jour
    expect(precedente(["/effectif", "/recherche?saison=s1"], "/joueur/j1")).toBe("/recherche?saison=s1"); // pas encore ecrite
    expect(precedente(["/joueur/j1"], "/joueur/j1")).toBeNull(); // ouverte directement
    expect(precedente([], "/joueur/j1")).toBeNull();
  });
});

describe("libelleRetour", () => {
  it("nomme la page de depart", () => {
    expect(libelleRetour("/recherche?saison=s1&poste=AT")).toBe("à la recherche");
    expect(libelleRetour("/effectif")).toBe("à l'effectif");
    expect(libelleRetour("/comparateur?j=a,b")).toBe("au comparateur");
    expect(libelleRetour("/club/c1/scouting")).toBe("au scouting du club");
    expect(libelleRetour("/club/c1")).toBe("à la fiche du club");
    expect(libelleRetour("/rapports/equipe/c1")).toBe("à l'analyse d'équipe");
    expect(libelleRetour("/rapports/prematch/c1?matchId=m")).toBe("au pré-match");
    expect(libelleRetour("/rapports")).toBe("aux rapports");
    expect(libelleRetour("/matchs/m1")).toBe("au match");
    expect(libelleRetour("/")).toBe("au tableau de bord");
  });

  it("ne dit rien d'une page inconnue (le repli de la fiche reste affiche)", () => {
    expect(libelleRetour("/une/page/inconnue")).toBeNull();
  });
});
