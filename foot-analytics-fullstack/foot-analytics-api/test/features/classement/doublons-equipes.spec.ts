import { memeClub, representantes } from "@/features/classement/doublons-equipes";

const eq = (id: string, clubId: string, nomClub: string) => ({ id, clubId, nomClub });

describe("meme club ?", () => {
  it("un sigle de feuille de match et le nom complet du calendrier sont le meme club", () => {
    expect(memeClub("SCOL", "SC Ouest Lyonnais")).toBe(true);
    expect(memeClub("SC Ouest Lyonnais", "SCOL")).toBe(true);
    expect(memeClub("FC Lyon Croix Rousse", "FCLCR")).toBe(true);
  });
  it("meme nom sans prefixe ni numero d'equipe", () => {
    expect(memeClub("O. Lyon Sud 2", "O. Lyon Sud")).toBe(true);
    expect(memeClub("AS Meyzieu", "FC Meyzieu")).toBe(true);
  });
  it("des clubs differents restent differents", () => {
    expect(memeClub("SC Ouest Lyonnais", "FC Villefranche")).toBe(false);
    expect(memeClub("US Genas", "US Meyzieu")).toBe(false);
  });
});

describe("representantes : le meme club en deux exemplaires dans un championnat", () => {
  const equipes = [
    eq("e1", "c1", "SCOL"),
    eq("e2", "c2", "SC Ouest Lyonnais"),
    eq("e3", "c3", "FC Villefranche"),
    eq("e4", "c4", "US Genas"),
  ];

  it("le doublon abrege est represente par l'equipe au nom complet ; les autres ne changent pas", () => {
    const rencontres = [
      { dom: "e1", ext: "e3" },
      { dom: "e4", ext: "e1" },
      { dom: "e3", ext: "e2" },
    ];
    const r = representantes(equipes, rencontres);
    expect(r.get("e1")).toBe("e2");
    expect(r.get("e2")).toBe("e2");
    expect(r.get("e3")).toBe("e3");
    expect(r.get("e4")).toBe("e4");
  });

  it("deux equipes qui se sont deja rencontrees ne sont jamais regroupees (un club ne joue pas contre lui-meme)", () => {
    const r = representantes([eq("e1", "c1", "AS Meyzieu"), eq("e2", "c2", "FC Meyzieu")], [{ dom: "e1", ext: "e2" }]);
    expect(r.get("e1")).toBe("e1");
    expect(r.get("e2")).toBe("e2");
  });

  it("deux noms equivalents, sans abrege : celle qui a le plus de matchs represente", () => {
    const r = representantes(
      [eq("a", "c1", "AS Meyzieu"), eq("b", "c2", "FC Meyzieu"), eq("c", "c3", "US Genas")],
      [
        { dom: "b", ext: "c" },
        { dom: "c", ext: "b" },
        { dom: "a", ext: "c" },
      ],
    );
    expect(r.get("a")).toBe("b");
    expect(r.get("b")).toBe("b");
  });

  it("deux equipes du meme club (meme clubId) ne sont pas touchees", () => {
    const r = representantes([eq("a", "c1", "FC Lyon"), eq("b", "c1", "FC Lyon")], []);
    expect([r.get("a"), r.get("b")]).toEqual(["a", "b"]);
  });
});
