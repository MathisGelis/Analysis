// Registre des demandes d'exercice de droits et signalements d'erreur : le staff signale, l'administrateur suit et traite.

import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { DemandeDroit } from "@/features/demandes-droits/demande-droit.entity";
import { echeanceDepuis, enRetard } from "@/features/demandes-droits/referentiel-demandes";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("demandes de droits (HTTP)", () => {
  let t: AppTest;
  let m: Monde;
  let admin: { jeton: string; user: Utilisateur };
  let staff: { jeton: string; user: Utilisateur };
  let joueurId: string;

  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    admin = await t.compte({ login: "ADEMDR01", role: "admin" });
    staff = await t.compte({ login: "UDEMDR01", role: "user", clubId: m.ol.id });
    joueurId = (await t.f.joueur({ nom: "SIGNALE", prenom: "Camille", clubId: m.ol.id } as any)).id;
  });
  afterAll(() => t.fermer());

  it("un compte du staff signale une erreur sur un joueur : une référence, une échéance à un mois, une trace sans nom", async () => {
    const r = await t.appel(staff)("POST", "/demandes-droits/signalements", { joueurId, categorie: "cartons" });
    expect(r.statut).toBe(200);
    expect(r.corps.reference).toMatch(/^DR-\d{4}-\d{4}$/);

    const d = await t.ds.getRepository(DemandeDroit).findOneByOrFail({ reference: r.corps.reference });
    expect(d).toMatchObject({
      type: "signalement",
      objet: "joueur",
      cibleId: joueurId,
      categorie: "cartons",
      statut: "recue",
      origine: "staff",
    });
    expect(new Date(d.echeance).getTime() - new Date(d.recueLe).getTime()).toBe(30 * 86_400_000);

    const trace = await t.ds.getRepository(JournalAudit).findOneByOrFail({ action: "demande_droit.signalee" });
    expect(trace.utilisateurId).toBe(staff.user.id);
    expect(JSON.stringify(trace)).not.toMatch(/SIGNALE|Camille/);
  });

  it("un doublon encore ouvert renvoie la même référence", async () => {
    const a = t.appel(staff);
    const r1 = await a("POST", "/demandes-droits/signalements", { joueurId, categorie: "poste" });
    const r2 = await a("POST", "/demandes-droits/signalements", { joueurId, categorie: "poste" });
    expect(r2.corps.reference).toBe(r1.corps.reference);
  });

  it("refuse un joueur inconnu, une catégorie libre et un compte non connecté", async () => {
    const a = t.appel(staff);
    expect((await a("POST", "/demandes-droits/signalements", { joueurId: "inconnu", categorie: "cartons" })).statut).toBe(404);
    expect((await a("POST", "/demandes-droits/signalements", { joueurId, categorie: "il a un nom faux" })).statut).toBe(400);
    // Un champ libre est ecarte par la validation : il n'est jamais stocke.
    const libre = await a("POST", "/demandes-droits/signalements", { joueurId, categorie: "identite", texte: "TEXTELIBRE" });
    expect(libre.statut).toBe(200);
    expect(JSON.stringify(await t.ds.getRepository(DemandeDroit).find())).not.toContain("TEXTELIBRE");
    expect((await t.appel()("POST", "/demandes-droits/signalements", { joueurId, categorie: "cartons" })).statut).toBe(401);
  });

  it("plafonne les signalements ouverts d'un compte et refuse un cibleId qui n'est pas un identifiant", async () => {
    const autre = await t.compte({ login: "UDEMDR02", role: "user", clubId: m.ol.id });
    const a = t.appel(autre);
    for (let i = 0; i < 20; i++) {
      const j = (await t.f.joueur({ nom: `PLAFOND${i}`, prenom: "X", clubId: m.ol.id } as any)).id;
      expect((await a("POST", "/demandes-droits/signalements", { joueurId: j, categorie: "poste" })).statut).toBe(200);
    }
    expect((await a("POST", "/demandes-droits/signalements", { joueurId, categorie: "identite" })).statut).toBe(429);
    expect((await t.appel(admin)("POST", "/demandes-droits", { type: "acces", objet: "joueur", cibleId: "Jean Dupont" })).statut).toBe(400);
    expect((await t.appel(admin)("GET", "/demandes-droits?statut=nimporte")).statut).toBe(400);
  });

  it("le registre est réservé à l'administrateur", async () => {
    const a = t.appel(staff);
    expect((await a("GET", "/demandes-droits")).statut).toBe(403);
    expect((await a("POST", "/demandes-droits", { type: "acces", objet: "joueur" })).statut).toBe(403);
    expect((await a("PATCH", "/demandes-droits/x", { statut: "traitee" })).statut).toBe(403);
  });

  it("l'administrateur enregistre une demande reçue, la fait avancer, la clôt ; une demande close ne se rouvre pas", async () => {
    const a = t.appel(admin);
    const creee = await a("POST", "/demandes-droits", { type: "contestation", objet: "score" });
    expect(creee.statut).toBe(200);
    expect(creee.corps).toMatchObject({ type: "contestation", objet: "score", statut: "recue", origine: "personne" });
    // Un type « signalement » n'est pas une demande de personne.
    expect((await a("POST", "/demandes-droits", { type: "signalement", objet: "joueur" })).statut).toBe(400);

    expect((await a("PATCH", `/demandes-droits/${creee.corps.id}`, { statut: "en_cours" })).corps.traiteeLe).toBeNull();
    const close = await a("PATCH", `/demandes-droits/${creee.corps.id}`, { statut: "traitee" });
    expect(close.corps.statut).toBe("traitee");
    expect(close.corps.traiteeLe).toBeTruthy();
    expect((await a("PATCH", `/demandes-droits/${creee.corps.id}`, { statut: "en_cours" })).statut).toBe(400);
    expect((await a("PATCH", "/demandes-droits/inconnue", { statut: "traitee" })).statut).toBe(404);

    const actions = (await t.ds.getRepository(JournalAudit).find()).map((x) => x.action);
    expect(actions).toEqual(expect.arrayContaining(["demande_droit.enregistree", "demande_droit.statut"]));
  });

  it("liste le registre, filtre par statut et repère les retards", async () => {
    const a = t.appel(admin);
    const tout = await a("GET", "/demandes-droits");
    expect(tout.statut).toBe(200);
    expect(tout.corps.length).toBeGreaterThanOrEqual(3);
    const ouvertes = await a("GET", "/demandes-droits?statut=recue");
    expect(ouvertes.corps.every((d: any) => d.statut === "recue")).toBe(true);
  });

  it("calcule l'échéance et le retard", () => {
    const recue = new Date("2026-01-01T00:00:00.000Z");
    const echeance = echeanceDepuis(recue);
    expect(echeance).toBe("2026-01-31T00:00:00.000Z");
    expect(enRetard(echeance, "recue", new Date("2026-02-01T00:00:00.000Z"))).toBe(true);
    expect(enRetard(echeance, "traitee", new Date("2026-02-01T00:00:00.000Z"))).toBe(false);
    expect(enRetard(echeance, "en_cours", new Date("2026-01-15T00:00:00.000Z"))).toBe(false);
  });
});
