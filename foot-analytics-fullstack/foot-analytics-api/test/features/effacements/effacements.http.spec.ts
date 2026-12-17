import { createHash } from "node:crypto";

// Liste de suppression : apres l'effacement d'un joueur, importer de nouveau la meme feuille de match ne ramene pas son nom.

import { Composition } from "@/features/matchs/composition.entity";
import { EffacementJoueur } from "@/features/effacements/effacement-joueur.entity";
import { cleDEmpreinte, EffacementsService, empreinte } from "@/features/effacements/effacements.service";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { MatchsService } from "@/features/matchs/matchs.service";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("liste de suppression des personnes effacees (HTTP)", () => {
  let t: AppTest;
  let m: Monde;
  let admin: { jeton: string; user: Utilisateur };
  let matchs: MatchsService;

  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    admin = await t.compte({ login: "AEFFAC01", role: "admin" });
    matchs = t.app.get(MatchsService);
  });
  afterAll(() => t.fermer());

  /** La feuille d'un match de OL Sud (domicile), telle que l'importation FMI la renvoie. */
  const feuille = (date: string) => ({
    clubDom: m.ol.id,
    clubExt: m.mions.id,
    date,
    statut: "joue",
    scoreDom: 1,
    scoreExt: 0,
    compositions: [
      { cote: "dom", numero: 9, titulaire: true, minutes: 90, nom: "EFFACEE", prenom: "Lou", licence: "LICEFF1" },
      { cote: "dom", numero: 10, titulaire: true, minutes: 90, nom: "SANSLICENCE", prenom: "Nia", licence: null },
      { cote: "dom", numero: 11, titulaire: true, minutes: 90, nom: "VOISINE", prenom: "Zoe", licence: "LICVOIS" },
      { cote: "ext", numero: 9, titulaire: true, minutes: 90, nom: "EFFACEE", prenom: "Lou", licence: "LICAUTRE" },
    ],
    evenements: [
      { type: "but", minute: 12, equipe: "dom", joueur: "EFFACEE Lou", joueur2: "VOISINE Zoe" },
      { type: "carton_jaune", minute: 40, equipe: "dom", joueur: "Nia SANSLICENCE", motif: "contestation" },
    ],
  });

  async function effacer(nom: string, prenom: string, licence: string | null) {
    const j = await t.f.joueur({ nom, prenom, clubId: m.ol.id, licence } as any);
    const r = await t.appel(admin)("POST", `/droits/joueurs/${j.id}/effacement`, { simulation: false });
    expect(r.statut).toBe(200);
    return r.corps;
  }

  it("un effacement laisse des empreintes, jamais le nom ni la licence", async () => {
    const bilan = await effacer("EFFACEE", "Lou", "LICEFF1");
    expect(bilan.bilan.marqueursDeSuppression).toBeGreaterThan(0);
    const lignes = await t.ds.getRepository(EffacementJoueur).find();
    const texte = JSON.stringify(lignes);
    expect(texte).not.toMatch(/EFFACEE|Lou|LICEFF1/i);
    expect(lignes.every((l) => /^[0-9a-f]{64}$/.test(l.empreinte))).toBe(true);
    // Les marqueurs ne se devinent pas sans la cle : une empreinte sans cle ne correspond a rien.
    expect(lignes.map((l) => l.empreinte)).not.toContain(createHash("sha256").update("licence|LICEFF1").digest("hex"));
  });

  it("une nouvelle importation de la meme feuille ne ramene pas le nom, la licence ni l'evenement ; les autres restent", async () => {
    const cree: any = await matchs.create(feuille("2026-10-04") as any);
    const compos = await t.ds.getRepository(Composition).find({ where: { matchId: cree.id } });
    const dom = compos.filter((c) => c.cote === "dom");

    expect(dom.find((c) => c.numero === 9)).toMatchObject({ nom: "Anonyme", prenom: null, licence: null });
    // Une licence differente est un homonyme : pas touchee.
    expect(compos.find((c) => c.cote === "ext")).toMatchObject({ nom: "EFFACEE", licence: "LICAUTRE" });
    expect(dom.find((c) => c.numero === 11)).toMatchObject({ nom: "VOISINE", licence: "LICVOIS" });
    expect(dom.find((c) => c.numero === 10)).toMatchObject({ nom: "SANSLICENCE" });

    const evts = await t.ds.getRepository(EvenementMatch).find({ where: { matchId: cree.id } });
    const but = evts.find((e) => e.type === "but")!;
    expect(but.joueur).toBe("Anonyme");
    expect(but.joueur2).toBe("VOISINE Zoe"); // le passeur n'est pas touche
    expect(evts.find((e) => e.type === "carton_jaune")!.joueur).toBe("Nia SANSLICENCE");

    const trace = await t.ds.getRepository(JournalAudit).findOneByOrFail({ action: "droits.reimport_neutralise" });
    expect(trace.details).toMatchObject({ compositions: 1, evenements: 1 });
    expect(JSON.stringify(trace)).not.toMatch(/EFFACEE|Lou/);
  });

  it("une mise a jour de la feuille (nouvel import du meme match) est neutralisee de la meme facon", async () => {
    const cree: any = await matchs.create({ ...feuille("2026-12-06"), compositions: [], evenements: [] } as any);
    await matchs.update(cree.id, { compositions: feuille("2026-12-06").compositions, evenements: feuille("2026-12-06").evenements } as any);
    const compos = await t.ds.getRepository(Composition).find({ where: { matchId: cree.id, cote: "dom" } });
    expect(compos.map((c) => c.nom).sort()).toEqual(["Anonyme", "SANSLICENCE", "VOISINE"]);
  });

  it("une personne sans licence effacee : toute ligne de son club portant ce nom est neutralisee, pas celle d'un autre club", async () => {
    await effacer("SANSLICENCE", "Nia", null);
    const cree: any = await matchs.create(feuille("2026-10-18") as any);
    const compos = await t.ds.getRepository(Composition).find({ where: { matchId: cree.id } });
    expect(compos.find((c) => c.cote === "dom" && c.numero === 10)).toMatchObject({ nom: "Anonyme", prenom: null });
    // Meme nom dans un autre club (le visiteur) : pas touche.
    const autre: any = await matchs.create({
      clubDom: m.mions.id,
      clubExt: m.ol.id,
      date: "2026-10-25",
      statut: "joue",
      scoreDom: 0,
      scoreExt: 0,
      compositions: [{ cote: "dom", numero: 3, titulaire: true, minutes: 90, nom: "SANSLICENCE", prenom: "Nia", licence: null }],
      evenements: [],
    } as any);
    expect((await t.ds.getRepository(Composition).findOneByOrFail({ matchId: autre.id })).nom).toBe("SANSLICENCE");
  });

  it("deux personnes de meme nom dans un club, l'une avec licence puis l'autre sans : les deux marqueurs existent", async () => {
    const svc = t.app.get(EffacementsService);
    const p = { clubId: m.ol.id, nom: "HOMONYME", prenom: "Sam" };
    expect(await svc.enregistrer({ ...p, licence: "LICHOM1" })).toBeGreaterThan(0);
    expect(await svc.enregistrer({ ...p, licence: null })).toBeGreaterThan(0); // « nom-tous » n'est pas masque par « nom »
    const cree: any = await matchs.create({
      clubDom: m.ol.id,
      clubExt: m.mions.id,
      date: "2026-11-15",
      statut: "joue",
      scoreDom: 0,
      scoreExt: 0,
      compositions: [{ cote: "dom", numero: 5, titulaire: true, minutes: 90, nom: "HOMONYME", prenom: "Sam", licence: "LICAUTRE2" }],
      evenements: [],
    } as any);
    expect((await t.ds.getRepository(Composition).findOneByOrFail({ matchId: cree.id })).nom).toBe("Anonyme");
  });

  it("en production, la cle des empreintes est obligatoire et assez longue ; hors production, un defaut sert", () => {
    expect(() => cleDEmpreinte({ NODE_ENV: "production" })).toThrow(/ERASURE_HASH_KEY/);
    expect(() => cleDEmpreinte({ NODE_ENV: "production", ERASURE_HASH_KEY: "courte", JWT_SECRET: "x".repeat(64) })).toThrow();
    expect(cleDEmpreinte({ NODE_ENV: "production", ERASURE_HASH_KEY: "k".repeat(32) })).toBe("k".repeat(32));
    expect(cleDEmpreinte({ NODE_ENV: "test" }).length).toBeGreaterThan(0);
  });

  it("sans marqueur correspondant, rien ne change ; l'effacement est idempotent ; la purge retire les marqueurs anciens", async () => {
    const svc = t.app.get(EffacementsService);
    const avant = await svc.compter();
    expect(await svc.enregistrer({ clubId: m.ol.id, licence: "LICEFF1", nom: "EFFACEE", prenom: "Lou" })).toBe(0);
    expect(await svc.compter()).toBe(avant);
    expect(empreinte("a")).toBe(empreinte("a"));

    expect(await svc.purger("2000-01-01T00:00:00.000Z")).toBe(0);
    expect(await svc.purger(new Date(Date.now() + 86_400_000).toISOString())).toBe(avant);
    expect(await svc.compter()).toBe(0);
    // Plus de marqueur : la feuille est reprise telle quelle.
    const cree: any = await matchs.create(feuille("2026-11-01") as any);
    expect((await t.ds.getRepository(Composition).find({ where: { matchId: cree.id, cote: "dom" } })).map((c) => c.nom).sort()).toEqual([
      "EFFACEE",
      "SANSLICENCE",
      "VOISINE",
    ]);
  });
});
