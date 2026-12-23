// Une blessure notee sur une feuille de match ou en direct reste au club du joueur (#172).

import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { FmiService } from "@/features/fmi/fmi.service";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

const noms = (corps: any) => (corps.evenements as any[]).filter((e) => e.type === "blessure").map((e) => e.joueur ?? e.joueurNom);

describe("blessures d'un match", () => {
  let t: AppTest;
  let m: Monde;
  const comptes: Record<string, { jeton: string }> = {};
  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    const tiers = await t.f.club("Club Tiers");
    comptes.ol = await t.compte({ login: "ROL", role: "referent", clubId: m.ol.id });
    comptes.mions = await t.compte({ login: "RMIONS", role: "referent", clubId: m.mions.id });
    comptes.tiers = await t.compte({ login: "RTIERS", role: "referent", clubId: tiers.id });
    comptes.educU20 = await t.compte({ login: "EU20", role: "user", clubId: m.ol.id, equipeIds: [m.u20.id] });
    comptes.educSen = await t.compte({ login: "ESEN", role: "user", clubId: m.ol.id, equipeIds: [m.sen26.id] });
    comptes.admin = await t.compte({ login: "ADM", role: "admin" });
    const depot = t.ds.getRepository(EvenementMatch);
    const ligne = (id: string, type: string, equipe: "dom" | "ext", joueur: string, joueur2?: string) =>
      depot.save(depot.create({ id, matchId: m.m26.id, type, equipe, joueur, joueur2, minute: 30, arret: 0 }));
    await ligne("b-dom", "blessure", "dom", "DURAND");
    await ligne("b-ext", "blessure", "ext", "MARTIN");
    await ligne("r-ext", "remplacement", "ext", "MARTIN", "PETIT");
  });
  afterAll(() => t.fermer());

  it.each([
    ["ol", ["DURAND"]],
    ["mions", ["MARTIN"]],
    ["tiers", []],
    ["educSen", ["DURAND"]],
    ["educU20", []],
    ["admin", ["DURAND", "MARTIN"]],
  ])("feuille de match lue par %s : %j", async (qui, attendu) => {
    const r = await t.appel(comptes[qui])("GET", `/matchs/${m.m26.id}`);
    expect(r.statut).toBe(200);
    expect(noms(r.corps).sort()).toEqual(attendu);
    expect(r.corps.evenements.filter((e: any) => e.type === "remplacement")).toHaveLength(1);
  });

  it("modifier le match ne rend ni n'efface la blessure de l'autre club", async () => {
    const r = await t.appel(comptes.ol)("PATCH", `/matchs/${m.m26.id}`, { heure: "15:00" });
    expect(noms(r.corps)).toEqual(["DURAND"]);
    const d = await t.appel(comptes.ol)("PATCH", `/matchs/${m.m26.id}/dispositifs`, { formationDom: "4-3-3" });
    expect(noms(d.corps)).toEqual(["DURAND"]);
    expect(await t.ds.getRepository(EvenementMatch).count({ where: { matchId: m.m26.id, type: "blessure" } })).toBe(2);
  });

  it("un club ne peut pas prendre la place de l'autre pour lire ses blessures", async () => {
    for (const corps of [{ clubExt: m.ol.id }, { clubExt: m.ol.id, equipeExtId: null }, { clubDom: m.mions.id, clubExt: m.ol.id }])
      expect((await t.appel(comptes.ol)("PATCH", `/matchs/${m.m26.id}`, corps)).statut).toBe(403);
    expect(noms((await t.appel(comptes.ol)("GET", `/matchs/${m.m26.id}`)).corps)).toEqual(["DURAND"]);
    const memes = await t.appel(comptes.ol)("PATCH", `/matchs/${m.m26.id}`, { clubDom: m.ol.id, clubExt: m.mions.id });
    expect(memes.statut).toBe(200);
  });

  it("remplacer les evenements d'un match garde la blessure que l'on ne voit pas", async () => {
    const appeler = t.appel(comptes.ol);
    const { evenements } = (await appeler("GET", `/matchs/${m.m26.id}`)).corps;
    expect((await appeler("PATCH", `/matchs/${m.m26.id}`, { evenements })).statut).toBe(200);
    expect(noms((await t.appel(comptes.admin)("GET", `/matchs/${m.m26.id}`)).corps).sort()).toEqual(["DURAND", "MARTIN"]);
  });

  it("stats du direct : le nombre de blessures suit l'equipe geree", async () => {
    const stats = async (qui: string) => (await t.appel(comptes[qui])("GET", `/analyse-jeu/joueurs/${m.joueurOl.id}/stats`)).corps.stats;
    expect((await stats("ol")).blessures).toBe(0);
    expect((await stats("educSen")).blessures).toBe(0);
    expect((await stats("educU20")).blessures).toBeNull();
  });

  it("la reponse d'un import suit la meme regle", async () => {
    const match = { id: m.m26.id, clubDom: m.ol.id, clubExt: m.mions.id, equipeDomId: m.sen26.id, equipeExtId: m.mionsSen26.id };
    const evenements = [
      { type: "blessure", equipe: "dom", joueur: "DURAND" },
      { type: "blessure", equipe: "ext", joueur: "MARTIN" },
    ];
    const espion = jest.spyOn(t.app.get(FmiService), "importPdf").mockResolvedValue({ ok: true, match: { ...match, evenements } } as never);
    const fd = new FormData();
    fd.append("file", new Blob(["%PDF-1.4\n"], { type: "application/pdf" }), "feuille.pdf");
    const url = `${(await t.app.getUrl()).replace("[::1]", "localhost")}/api/fmi/import`;
    const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${comptes.ol.jeton}` }, body: fd });
    espion.mockRestore();
    expect(noms(((await r.json()) as any).match)).toEqual(["DURAND"]);
  });

  it("direct : chacun voit les blessures de son equipe et celles qu'il a saisies, invites compris", async () => {
    const mt = await t.f.match({
      clubDom: m.ol.id,
      clubExt: m.mions.id,
      equipeDomId: m.sen26.id,
      equipeExtId: m.mionsSen26.id,
      saisonId: m.s26.id,
      date: "2026-11-22",
      statut: "prevu",
    } as any);
    const base = `/direct/matchs/${mt.id}`;
    const blessure = (cote: string, joueurNom: string) => ({ cote, type: "blessure", periode: 1, minute: 20, joueurNumero: 9, joueurNom });
    const saisir = async (qui: string, id: string, cote: string, nom: string) =>
      expect((await t.appel(comptes[qui])("PUT", `${base}/evenements/${id}`, blessure(cote, nom))).statut).toBe(200);
    await saisir("ol", "blessure-0001", "dom", "NOUS");
    await saisir("ol", "blessure-0002", "ext", "ADVERSE PAR OL");
    await saisir("mions", "blessure-0003", "ext", "MIONS");

    const { jeton } = (await t.appel(comptes.ol)("POST", `${base}/invitations`, { libelle: "Parent", peutChrono: true })).corps;
    const { session } = (await t.requete("POST", "/saisie/ouvrir", { jeton })).corps;
    const invite = { Authorization: `Invite ${session}` };
    const r = await t.requete("PUT", "/saisie/evenements/blessure-0004", blessure("ext", "ADVERSE PAR INVITE"), invite);
    expect(r.statut).toBe(200);

    const duCote = async (qui: string) => noms((await t.appel(comptes[qui])("GET", base)).corps).sort();
    expect(await duCote("ol")).toEqual(["ADVERSE PAR INVITE", "ADVERSE PAR OL", "NOUS"]);
    expect(await duCote("educSen")).toEqual(["NOUS"]); // meme equipe, mais il n'a pas note l'adversaire
    expect(await duCote("mions")).toEqual(["ADVERSE PAR INVITE", "ADVERSE PAR OL", "MIONS"]);
    // L'invite n'est pas du staff : il ne lit que ce qu'il a note, y compris apres une action sur le chrono.
    expect(noms((await t.requete("GET", "/saisie/etat", undefined, invite)).corps)).toEqual(["ADVERSE PAR INVITE"]);
    const chrono = await t.requete("POST", "/saisie/chrono", { action: "demarrer" }, invite);
    expect(noms(chrono.corps)).toEqual(["ADVERSE PAR INVITE"]);
    expect(noms((await t.appel(comptes.mions)("POST", `${base}/chrono`, { action: "pause" })).corps)).not.toContain("NOUS");
    expect(await duCote("admin")).toHaveLength(4);
  });
});
