import { DataSource } from "typeorm";
import { validateSync } from "class-validator";

import { Club } from "@/features/clubs/club.entity";
import { UpsertClubDto } from "@/features/clubs/clubs.dto";
import { ClubsService } from "@/features/clubs/clubs.service";
import { creerBaseTest } from "@test/support/test-db";

describe("couleurs des clubs lues sur les feuilles de match", () => {
  let ds: DataSource;
  let svc: ClubsService;
  const lire = async (id = "c1") => {
    const { couleur, couleur2, couleursSource } = await svc.findOne(id);
    return { couleur, couleur2, couleursSource };
  };

  beforeEach(async () => {
    ds = await creerBaseTest();
    svc = new ClubsService(ds.getRepository(Club));
    await ds.getRepository(Club).insert({ id: "c1", nom: "Olympique Valdoise" });
  });
  afterEach(() => ds.destroy());

  it("remplissent un club sans couleur choisie, une ou deux couleurs", async () => {
    expect(await svc.noterCouleursFmi("c1", ["#174987", "#c62a37"])).toBe(true);
    expect(await lire()).toEqual({ couleur: "#174987", couleur2: "#c62a37", couleursSource: "fmi" });
    expect(await svc.noterCouleursFmi("c1", ["#174987"])).toBe(true);
    expect(await lire()).toEqual({ couleur: "#174987", couleur2: null, couleursSource: "fmi" });
  });

  it("n'ecrivent rien quand elles sont deja les memes, absentes ou invalides", async () => {
    await svc.noterCouleursFmi("c1", ["#174987", "#c62a37"]);
    const ecriture = jest.spyOn(ds.getRepository(Club), "update");
    for (const c of [["#174987", "#c62a37"], [], undefined, null, "rouge", ["red;}"], [12]])
      expect(await svc.noterCouleursFmi("c1", c)).toBe(false);
    expect(ecriture).not.toHaveBeenCalled();
    expect(await lire()).toMatchObject({ couleur: "#174987", couleur2: "#c62a37" });
  });

  it("ne remplacent jamais une couleur choisie a la main", async () => {
    await svc.update("c1", { couleur: "#0a7a3c" });
    expect(await svc.noterCouleursFmi("c1", ["#174987", "#c62a37"])).toBe(false);
    expect(await lire()).toEqual({ couleur: "#0a7a3c", couleur2: null, couleursSource: "manuel" });
    const autre = await svc.create({ nom: "Etoile Sud-Lac", couleur: "#0a7a3c" });
    expect((await lire(autre.id)).couleursSource).toBe("manuel");
  });

  it("une modification sans couleur ne change pas leur origine", async () => {
    await svc.noterCouleursFmi("c1", ["#174987"]);
    await svc.update("c1", { ville: "Valdoise" });
    expect((await lire()).couleursSource).toBe("fmi");
  });

  it("l'API n'accepte que le format #rrggbb", () => {
    const erreurs = (couleur: string) => validateSync(Object.assign(new UpsertClubDto(), { nom: "X", couleur, couleur2: couleur })).length;
    expect(erreurs("#1A2b3c")).toBe(0);
    for (const c of ["red", "#fff", "#1a2b3c;", "url(x)", null as unknown as string]) expect(erreurs(c)).toBeGreaterThan(0);
  });
});
