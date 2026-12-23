// Un referent importe une feuille : le classement et les effectifs se mettent a jour sans administrateur (#171).

import { AppTest, creerAppTest } from "@test/support/app-test";
import neuville from "@test/support/fixtures/fmi-reference.parsed.json";
import { ClassementService } from "@/features/classement/classement.service";
import { LigneClassement } from "@/features/classement/ligne-classement.entity";
import { DerivationService } from "@/features/derivation/derivation.service";
import { FmiService } from "@/features/fmi/fmi.service";
import { Joueur } from "@/features/joueurs/joueur.entity";

describe("reconstruction apres l'import d'un referent", () => {
  let t: AppTest;
  beforeAll(async () => {
    t = await creerAppTest();
    jest.spyOn(t.app.get(FmiService) as any, "parseBuffer").mockResolvedValue(neuville);
  });
  afterAll(async () => {
    await t.fermer();
    jest.restoreAllMocks();
  });

  async function importer(jeton: string) {
    const fd = new FormData();
    fd.append("file", new Blob(["%PDF-1.4\n"], { type: "application/pdf" }), "feuille.pdf");
    const base = `${(await t.app.getUrl()).replace("[::1]", "localhost")}/api`;
    const headers = { Authorization: `Bearer ${jeton}` };
    return (await fetch(`${base}/fmi/import?recompute=false`, { method: "POST", headers, body: fd })).status;
  }

  it("refusee avant l'import, permise une fois apres : classement et joueurs sont crees", async () => {
    const club = await t.f.club("Club Test");
    const referent = await t.compte({ login: "RIMPORT", role: "referent", clubId: club.id });
    const autre = await t.compte({ login: "RAUTRE", role: "referent", clubId: club.id });
    const appeler = t.appel(referent);
    expect((await appeler("POST", "/derivation/rebuild/tache")).statut).toBe(403);

    expect(await importer(referent.jeton)).toBe(201);
    expect(await t.ds.getRepository(LigneClassement).count()).toBe(0);
    expect((await t.appel(autre)("POST", "/derivation/rebuild/tache")).statut).toBe(403);

    const lance = await appeler("POST", "/derivation/rebuild/tache");
    expect(lance.statut).toBe(202);
    let etat = lance.corps;
    for (let i = 0; i < 200 && etat.statut === "en_cours"; i++) {
      await new Promise((r) => setTimeout(r, 50));
      etat = (await appeler("GET", `/derivation/rebuild/tache/${lance.corps.id}`)).corps;
    }
    expect(etat.statut).toBe("terminee");
    expect(Object.keys(etat.resultat).sort()).toEqual(["classement", "joueurs", "ok"]);
    expect(await t.ds.getRepository(LigneClassement).count()).toBeGreaterThan(0);
    expect(await t.ds.getRepository(Joueur).count()).toBeGreaterThan(0);
    expect((await appeler("POST", "/derivation/rebuild/tache")).statut).toBe(403);
  });

  it("un import refuse ne donne aucun droit ; l'erreur technique d'une reconstruction ne sort pas", async () => {
    const club = await t.f.club("Club Erreur");
    const educ = await t.compte({ login: "EERREUR", role: "user", clubId: club.id });
    const service = t.app.get(FmiService) as any;
    jest.spyOn(service, "importPdf").mockRejectedValueOnce(new Error("illisible"));
    expect(await importer(educ.jeton)).toBe(500);
    expect((await t.appel(educ)("POST", "/derivation/rebuild/tache")).statut).toBe(403);

    expect(await importer(educ.jeton)).toBe(201);
    jest.spyOn(t.app.get(DerivationService), "rebuildAll").mockRejectedValueOnce(new Error("SQL secret"));
    const { corps } = await t.appel(educ)("POST", "/derivation/rebuild/tache");
    await new Promise((r) => setTimeout(r, 50));
    const etat = (await t.appel(educ)("GET", `/derivation/rebuild/tache/${corps.id}`)).corps;
    expect(etat.statut).toBe("echec");
    expect(JSON.stringify(etat)).not.toContain("SQL secret");
  });

  it("deux calculs simultanes ne doublent ni les joueurs ni le classement", async () => {
    const derivation = t.app.get(DerivationService);
    const [joueurs, classement] = [t.ds.getRepository(Joueur), t.ds.getRepository(LigneClassement)];
    await derivation.rebuildAll();
    const attendu = [await joueurs.count(), await classement.count()];
    await joueurs.clear();
    await classement.clear();
    await Promise.all([
      derivation.recomputeJoueurs(),
      derivation.recomputeJoueurs(),
      derivation.rebuildClassement(),
      derivation.rebuildClassement(),
      t.app.get(ClassementService).recalculer(),
    ]);
    expect([await joueurs.count(), await classement.count()]).toEqual(attendu);
  });
});
