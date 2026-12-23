import { unALaFois } from "@/common/un-a-la-fois";

describe("unALaFois", () => {
  it("un travail a la fois, dans l'ordre, et un echec ne bloque pas la suite", async () => {
    const file = unALaFois();
    const journal: string[] = [];
    const travail =
      (nom: string, echoue = false) =>
      async () => {
        journal.push(`debut ${nom}`);
        await new Promise((r) => setTimeout(r, 5));
        journal.push(`fin ${nom}`);
        if (echoue) throw new Error(nom);
        return nom;
      };
    const bilan = await Promise.allSettled([file(travail("a")), file(travail("b", true)), file(travail("c"))]);
    expect(journal).toEqual(["debut a", "fin a", "debut b", "fin b", "debut c", "fin c"]);
    expect(bilan.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
  });
});
