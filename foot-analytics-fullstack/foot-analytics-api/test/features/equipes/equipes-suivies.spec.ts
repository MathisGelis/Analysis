import { equipesSuivies, rattachements } from "@/features/equipes/equipes-suivies";

const equipe = (id: string, clubId: string, poule = "A", division: string | null = "D2") => ({
  id,
  clubId,
  categorie: "Seniors",
  division,
  competitionLibelle: "Seniors D2",
  poule,
});

describe("equipes suivies", () => {
  const equipes = [equipe("a25", "a", "B"), equipe("a26", "a", "C"), equipe("aU", "a", "C", "D4"), equipe("b26", "b")];

  it("un joueur rattache suffit, et le meme niveau d'une autre saison suit", () => {
    expect([...equipesSuivies(equipes, [{ clubId: "a", equipesAttachees: ["a25"] }]).keys()]).toEqual(["a25", "a26"]);
    expect(equipesSuivies(equipes, [{ clubId: "a", equipesAttachees: null }]).size).toBe(0);
  });
  it("un joueur parti ailleurs ne fait pas suivre l'equipe de son ancien club", () => {
    expect(equipesSuivies(equipes, [{ clubId: "b", equipesAttachees: ["a26"] }]).size).toBe(0);
  });
  it("ne touche jamais a un rattachement du staff, et ne rattache qu'aux equipes suivies du club actuel", () => {
    const suivies = equipesSuivies(equipes, [
      { clubId: "a", equipesAttachees: ["a26"] },
      { clubId: "b", equipesAttachees: ["b26"] },
    ]);
    expect(rattachements({ equipesAttachees: ["aU"] }, "a", ["a26"], suivies)).toEqual(["aU"]);
    expect(rattachements({ equipesAttachees: null }, "a", ["a26", "aU"], suivies)).toEqual(["a26"]);
    expect(rattachements({ equipesAttachees: [] }, "a", ["a26"], suivies)).toEqual([]); // detache par le staff
    expect(rattachements(null, "b", ["a26", "b26"], suivies)).toEqual(["b26"]);
    expect(rattachements(null, "a", ["aU"], suivies)).toBeNull();
  });
});
