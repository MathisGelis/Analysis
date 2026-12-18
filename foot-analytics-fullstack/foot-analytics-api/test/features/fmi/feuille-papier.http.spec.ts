// Feuille de match papier (issue #135) : saisie dans le formulaire, meme chemin d'import qu'une FMI numerique.
// Donnees entierement synthetiques : aucune vraie feuille, aucun vrai nom.

import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Match } from "@/features/matchs/match.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";

function equipe(prefixe: string, base: number) {
  return Array.from({ length: 14 }, (_, i) => ({
    numero: i + 1,
    licence: String(base + i),
    nom: `${prefixe}${i + 1}`,
    prenom: `Test${i + 1}`,
    titulaire: i < 11,
    capitaine: i === 0,
    ...(i === 3 ? { carton: "jaune", minuteCarton: 33 } : {}),
    ...(i === 5 ? { blesse: true } : {}),
  }));
}

function feuille(extra: Record<string, unknown> = {}) {
  return {
    numeroMatch: "99123456",
    date: "2026-01-18",
    heure: "15h00",
    competition: "Seniors D2",
    poule: "A",
    journee: "9",
    equipeRecevante: "FC Synthetique Alpha",
    equipeVisiteuse: "AS Synthetique Beta",
    scoreRecevant: 2,
    scoreVisiteur: 1,
    compoRecevante: equipe("ALPHA", 700000),
    compoVisiteuse: equipe("BETA", 800000),
    bancRecevant: [{ nomComplet: "ENCADRANT Alpha", fonction: "E" }],
    bancVisiteur: [{ nomComplet: "ENCADRANT Beta", fonction: "E" }],
    officiels: [{ role: "centre", nomComplet: "ARBITRE Synth" }],
    ...extra,
  };
}

describe("POST /fmi/papier", () => {
  let t: AppTest;
  let jeton: string;
  beforeAll(async () => {
    t = await creerAppTest();
    jeton = (await t.compte({ login: "APAPIER01", role: "admin" })).jeton;
  });
  afterAll(() => t.fermer());

  it("cree le match, les compositions et les cartons, puis trace l'import sans nom", async () => {
    const r = await t.appel({ jeton })("POST", "/fmi/papier", feuille());
    expect(r.statut).toBe(201);
    expect(r.corps.ok).toBe(true);
    expect(r.corps.reimport).toBe(false);
    const match = await t.ds.getRepository(Match).findOneByOrFail({ id: r.corps.matchId });
    expect(match.numeroFmi).toBe("99123456");
    expect(await t.ds.getRepository(Composition).countBy({ matchId: match.id })).toBe(28);
    const evts = await t.ds.getRepository(EvenementMatch).findBy({ matchId: match.id });
    expect(evts.filter((e: any) => /carton/i.test(String(e.type))).length).toBeGreaterThanOrEqual(2);
    const trace = await t.ds.getRepository(JournalAudit).findOneByOrFail({ action: "fmi.import" });
    expect(JSON.stringify(trace)).not.toMatch(/ALPHA|BETA|Synth|Test\d/);
    expect(trace.details).toMatchObject({ source: "papier", miseAJour: false });
  });

  it("reimporter le meme numero met a jour le match", async () => {
    const r = await t.appel({ jeton })("POST", "/fmi/papier", feuille({ scoreRecevant: 3 }));
    expect(r.statut).toBe(201);
    expect(r.corps.reimport).toBe(true);
  });

  it("un compte non administrateur ne remplace pas un match deja importe", async () => {
    const u = await t.compte({ login: "UPAPIER02", role: "user" });
    const r = await t.appel(u)("POST", "/fmi/papier", feuille());
    expect(r.statut).toBe(409);
    const trace = await t.ds.getRepository(JournalAudit).find({ where: { action: "fmi.import" } });
    expect(trace.some((x: any) => x.details?.ecrase === true)).toBe(true);
  });

  it("un compte non administrateur peut importer une nouvelle feuille", async () => {
    const u = await t.compte({ login: "UPAPIER03", role: "user" });
    const r = await t.appel(u)("POST", "/fmi/papier", feuille({ numeroMatch: "99123457" }));
    expect(r.statut).toBe(201);
  });

  it.each([
    ["date impossible", { date: "2026-02-31" }],
    ["date trop eloignee", { date: "2031-01-18" }],
  ])("refuse : %s", async (_n, extra) => {
    const r = await t.appel({ jeton })("POST", "/fmi/papier", feuille({ numeroMatch: "99123458", ...extra }));
    expect(r.statut).toBe(400);
  });

  it.each([
    ["numero invalide", { numeroMatch: "abc" }],
    ["date invalide", { date: "demain" }],
    ["score negatif", { scoreRecevant: -1 }],
    ["licence invalide", { compoRecevante: [{ nom: "X", titulaire: true, licence: "12" }] }],
    ["carton inconnu", { compoRecevante: [{ nom: "X", titulaire: true, carton: "bleu" }] }],
    ["trop de joueurs", { compoRecevante: Array.from({ length: 26 }, (_, i) => ({ nom: `N${i}`, titulaire: false })) }],
  ])("refuse : %s", async (_nom, extra) => {
    const r = await t.appel({ jeton })("POST", "/fmi/papier", feuille(extra as any));
    expect(r.statut).toBe(400);
  });

  it("refuse un appel anonyme", async () => {
    const r = await t.appel()("POST", "/fmi/papier", feuille());
    expect([401, 403]).toContain(r.statut);
  });
});
