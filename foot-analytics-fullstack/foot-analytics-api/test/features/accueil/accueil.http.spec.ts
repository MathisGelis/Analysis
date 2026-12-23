// L'accueil d'un nouveau club par HTTP : invitation, lien d'activation, import, choix du club, equipes suivies (#178).

import "@test/support/limites-larges";

import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";
import { TABLES_D_EQUIPE, TABLES_DU_CLUB } from "@/features/accueil/accueil.service";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { FmiService } from "@/features/fmi/fmi.service";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Match } from "@/features/matchs/match.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { DerivationService } from "@/features/derivation/derivation.service";

const MOT_DE_PASSE = "Quatre-Mots-Bien-Choisis";

describe("accueil d'un nouveau club", () => {
  let t: AppTest;
  let m: Monde;
  let admin: { jeton: string };
  let numero = 0;
  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    admin = await t.compte({ login: "ADM", role: "admin" });
  });
  afterAll(() => t.fermer());
  afterEach(() => jest.restoreAllMocks());

  const joueur = (club: string, n: number) => ({
    numero: n,
    nom: `${club.toUpperCase()}NOM${n}`,
    prenom: "Alex",
    licence: `99${club.length}${String(club.charCodeAt(0)).padStart(3, "0")}${String(n).padStart(4, "0")}`,
    titulaire: true,
    capitaine: n === 1,
  });
  const feuille = (dom: string, ext: string, extra: Record<string, unknown> = {}) => ({
    numero_match: `77${++numero}`,
    date: `${String(numero).padStart(2, "0")}/11/2026`,
    competition: "Seniors D3 / Phase Unique",
    poule: "B",
    equipe_recevante: `${dom} 1`,
    equipe_visiteuse: `${ext} 1`,
    score_recevant: 1,
    score_visiteur: 0,
    compo_recevante: Array.from({ length: 11 }, (_, i) => joueur(dom, i + 1)),
    compo_visiteuse: Array.from({ length: 11 }, (_, i) => joueur(ext, i + 1)),
    ...extra,
  });
  async function importer(jeton: string, parsed: unknown) {
    jest.spyOn(t.app.get(FmiService) as any, "parseBuffer").mockResolvedValue(parsed);
    const fd = new FormData();
    fd.append("file", new Blob(["%PDF-1.4\n"], { type: "application/pdf" }), "f.pdf");
    const url = `${(await t.app.getUrl()).replace("[::1]", "localhost")}/api/fmi/import?recompute=false`;
    return (await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: fd })).status;
  }
  const inviter = async (nom: string) => {
    const r = await t.appel(admin)("POST", "/utilisateurs", { prenom: "Camille", nom, role: "referent", nouveauClub: true });
    expect(r.statut).toBe(201);
    return r.corps;
  };
  const referentSansClub = async (login: string) => {
    const c = await t.compte({ login, role: "referent" });
    return { ...c, appeler: t.appel(c) };
  };

  it("seul l'administrateur invite un referent sans club, et seulement un referent", async () => {
    const ref = await t.compte({ login: "RINVITE", role: "referent", clubId: m.ol.id });
    const corps = { prenom: "Lou", nom: "Refus", role: "referent", nouveauClub: true };
    expect((await t.appel(ref)("POST", "/utilisateurs", corps)).statut).toBe(403);
    expect((await t.appel(admin)("POST", "/utilisateurs", { ...corps, nouveauClub: undefined })).statut).toBe(400);
    expect((await t.appel(admin)("POST", "/utilisateurs", { ...corps, role: "user" })).statut).toBe(400);
    const invite = await inviter("Modifiable");
    expect((await t.appel(admin)("PATCH", `/utilisateurs/${invite.id}`, { prenom: "Claude" })).statut).toBe(200);
  });

  describe("lien d'activation", () => {
    const lire = (jeton: string) => t.appel()("POST", "/auth/activation/lire", { jeton });
    const activer = (jeton: string, password = MOT_DE_PASSE) => t.appel()("POST", "/auth/activation", { jeton, password });

    it("dit a qui il est sans se consommer, refuse un mot de passe faible, puis ouvre la session une seule fois", async () => {
      const { id, initialPassword } = await inviter("Laurent");
      const lien = await t.appel(admin)("POST", `/utilisateurs/${id}/lien`);
      expect(lien.statut).toBe(201);
      const jeton = lien.corps.jeton;
      for (let i = 0; i < 2; i++) expect((await lire(jeton)).corps).toEqual({ prenom: "Camille", login: "CLAURENT" });
      expect((await activer(jeton, "azerty")).corps.code).toBe("MOT_DE_PASSE_FAIBLE");
      const ouvert = await activer(jeton);
      expect(ouvert.corps).toMatchObject({
        token: expect.any(String),
        user: { login: "CLAURENT", clubId: null, mustChangePassword: false },
      });
      expect((await activer(jeton)).statut).toBe(404);
      expect((await lire(jeton)).statut).toBe(404);
      const connexion = (password: string) => t.appel()("POST", "/auth/login", { login: "CLAURENT", password });
      expect((await connexion(initialPassword)).statut).toBe(401);
      expect((await connexion(MOT_DE_PASSE)).statut).toBe(201);
    });

    it("deux ouvertures simultanees : une seule gagne", async () => {
      const { id } = await inviter("Simultane");
      const { jeton } = (await t.appel(admin)("POST", `/utilisateurs/${id}/lien`)).corps;
      const statuts = (await Promise.all([activer(jeton), activer(jeton, "Une-Autre-Phrase-Longue")])).map((r) => r.statut).sort();
      expect(statuts).toEqual([201, 404]);
    });

    it("un nouveau lien, une reinitialisation, une desactivation ou l'expiration coupent l'ancien", async () => {
      const { id } = await inviter("Coupe");
      const nouveau = async () => (await t.appel(admin)("POST", `/utilisateurs/${id}/lien`)).corps.jeton as string;
      const modifier = (corps: unknown) => t.appel(admin)("PATCH", `/utilisateurs/${id}`, corps);
      const [premier, second] = [await nouveau(), await nouveau()];
      expect((await lire(premier)).statut).toBe(404);
      expect((await lire(second)).statut).toBe(201);
      await modifier({ reinitialiserMotDePasse: true });
      expect((await lire(second)).statut).toBe(404);
      const troisieme = await nouveau();
      await modifier({ actif: false });
      expect((await activer(troisieme)).statut).toBe(404);
      expect((await t.appel(admin)("POST", `/utilisateurs/${id}/lien`)).statut).toBe(400);
      await modifier({ actif: true });
      const quatrieme = await nouveau();
      await t.ds.getRepository(Utilisateur).update(id, { activationExpireLe: new Date(Date.now() - 1000).toISOString() });
      expect((await activer(quatrieme)).statut).toBe(404);
      for (const faux of ["", "x", "a".repeat(43)]) expect((await lire(faux)).statut).toBe(404);
    });

    it("un compte promu ou change de club perd le lien cree pour l'ancien perimetre", async () => {
      const ref = await t.compte({ login: "RPROMO", role: "referent", clubId: m.ol.id });
      const educ = await t.compte({ login: "EPROMO", role: "user", clubId: m.ol.id });
      const lien = async () => (await t.appel(ref)("POST", `/utilisateurs/${educ.user.id}/lien`)).corps.jeton as string;
      const premier = await lien();
      await t.appel(admin)("PATCH", `/utilisateurs/${educ.user.id}`, { role: "referent" });
      expect((await activer(premier)).statut).toBe(404);
      await t.appel(admin)("PATCH", `/utilisateurs/${educ.user.id}`, { role: "user" });
      const second = await lien();
      await t.appel(admin)("PATCH", `/utilisateurs/${educ.user.id}`, { clubId: m.mions.id });
      expect((await activer(second)).statut).toBe(404);
    });

    it("un referent ne cree de lien que pour ses educateurs, jamais pour lui ; l'empreinte ne sort pas", async () => {
      const ref = await t.compte({ login: "RLIEN", role: "referent", clubId: m.ol.id });
      const educ = await t.compte({ login: "ELIEN", role: "user", clubId: m.ol.id });
      const ailleurs = await t.compte({ login: "EAILLEURS", role: "user", clubId: m.mions.id });
      const lien = (id: string) => t.appel(ref)("POST", `/utilisateurs/${id}/lien`);
      expect((await lien(educ.user.id)).statut).toBe(201);
      expect((await lien(ailleurs.user.id)).statut).toBe(404);
      expect((await lien(ref.user.id)).statut).toBe(404);
      expect((await t.appel(educ)("POST", `/utilisateurs/${educ.user.id}/lien`)).statut).toBe(403);
      const liste = JSON.stringify((await t.appel(ref)("GET", "/utilisateurs")).corps);
      expect(liste).not.toContain("activation");
    });
  });

  it("sans club, rien d'autre que l'accueil, l'import et son compte", async () => {
    const { appeler } = await referentSansClub("RSANS");
    for (const c of ["/clubs", "/matchs", "/joueurs", "/equipes", "/utilisateurs", "/blessures", "/classement", `/matchs/${m.m26.id}`])
      expect([c, (await appeler("GET", c)).corps.code]).toEqual([c, "CLUB_A_CHOISIR"]);
    expect((await appeler("GET", "/auth/me")).statut).toBe(200);
    expect((await appeler("GET", "/accueil")).corps).toEqual({ club: null, feuilles: 0, clubs: [], equipes: [] });
    expect((await appeler("POST", "/accueil/equipes", { equipeIds: [m.sen26.id] })).statut).toBe(403);
  });

  it("le parcours complet : feuilles, club, equipes, puis un nouveau joueur rattache tout seul", async () => {
    const r = await referentSansClub("RPARCOURS");
    for (const f of [feuille("Alpha", "Beta"), feuille("Gamma", "Alpha"), feuille("Alpha", "Delta")])
      expect(await importer(r.jeton, f)).toBe(201);
    await t.app.get(DerivationService).rebuildAll();
    const etat = (await r.appeler("GET", "/accueil")).corps;
    expect(etat).toMatchObject({ club: null, feuilles: 3, clubs: [{ nom: "Alpha", feuilles: 3 }] });

    const beta = (await t.appel(admin)("GET", "/clubs")).corps.find((c: any) => c.nom === "Beta");
    expect((await r.appeler("POST", "/accueil/club", { clubId: beta.id })).statut).toBe(403); // une feuille sur trois
    expect((await r.appeler("POST", "/accueil/club", { clubId: m.ol.id })).statut).toBe(403); // pas sur ses feuilles
    const choisi = await r.appeler("POST", "/accueil/club", { clubId: etat.clubs[0].id });
    expect(choisi.statut).toBe(201);
    expect(choisi.corps).toMatchObject({ club: { nom: "Alpha" }, clubs: [], equipes: [{ feuilles: 3, joueurs: 11, suivie: false }] });
    expect((await r.appeler("POST", "/accueil/club", { clubId: beta.id })).statut).toBe(409);
    // Une feuille peut etre fausse : le choix leve une alerte dans le journal de l'administrateur.
    const levees = await t.ds.getRepository(JournalAudit).countBy({ action: "alerte.club_choisi", utilisateurId: r.user.id });
    expect(levees).toBe(1);
    expect((await r.appeler("GET", "/matchs")).statut).toBe(200); // l'application s'ouvre

    const equipeId = choisi.corps.equipes[0].id;
    expect((await r.appeler("POST", "/accueil/equipes", { equipeIds: [m.sen26.id] })).statut).toBe(403);
    expect((await r.appeler("POST", "/accueil/equipes", { equipeIds: [equipeId] })).corps.equipes[0].suivie).toBe(true);
    const fiches = await t.ds.getRepository(Joueur).find({ where: { clubId: etat.clubs[0].id } });
    expect(fiches).toHaveLength(11);
    expect(fiches.every((j) => j.equipesAttachees?.includes(equipeId))).toBe(true);
    // Le suivi medical, qui exige le rattachement, marche tout de suite.
    const blessure = { joueurId: fiches[0].id, localisation: "Dos", dateDebut: "2026-11-20", statut: "Indisponible" };
    expect((await r.appeler("POST", "/blessures", blessure)).statut).toBe(201);

    const suite = feuille("Alpha", "Epsilon");
    suite.compo_recevante[10] = joueur("Alpha", 27);
    await importer(r.jeton, suite);
    await t.app.get(DerivationService).rebuildAll();
    const nouveau = await t.ds.getRepository(Joueur).findOneByOrFail({ nom: "ALPHANOM27" });
    expect(nouveau.equipesAttachees).toEqual([equipeId]);
    const adversaire = await t.ds.getRepository(Joueur).findOneByOrFail({ nom: "EPSILONNOM1" });
    expect(adversaire.equipesAttachees ?? []).toEqual([]);
  });

  it("un club deja utilise ne se prend pas : compte existant, ou donnees saisies par l'administrateur", async () => {
    const a = await referentSansClub("RPRIS1");
    await importer(a.jeton, feuille("Zeta", "Eta"));
    const clubs = (await a.appeler("GET", "/accueil")).corps.clubs;
    const [zeta, eta] = ["Zeta", "Eta"].map((n) => clubs.find((c: any) => c.nom === n).id);
    await t.compte({ login: "RZETA", role: "referent", clubId: zeta });
    expect((await a.appeler("POST", "/accueil/club", { clubId: zeta })).statut).toBe(409);
    const depot = t.ds.getRepository(Blessure);
    const b = await depot.save(
      depot.create({ joueurId: "x", clubId: eta, localisation: "Dos", dateDebut: "2026-10-01", statut: "Reprise" }),
    );
    expect((await a.appeler("POST", "/accueil/club", { clubId: eta })).statut).toBe(409);
    await depot.delete(b.id);
    expect((await a.appeler("POST", "/accueil/club", { clubId: eta })).statut).toBe(201);
  });

  it("chaque table ou un staff ecrit empeche de prendre le club", () => {
    const connues = new Set([...TABLES_DU_CLUB, ...TABLES_D_EQUIPE]);
    // Rangees par club ou par equipe, mais remplies par les feuilles, le calendrier ou l'application : elles ne disent rien d'un staff.
    const ignorees = new Set(["equipes", "joueurs", "classement", "coachs", "journal_audit", "rapports_scouting", "demandes_droits"]);
    const oubliees = t.ds.entityMetadatas
      .filter((e) => e.columns.some((c) => ["clubId", "equipeId"].includes(c.propertyName)))
      .filter((e) => !connues.has(e.target as never) && !ignorees.has(e.tableName))
      .map((e) => e.tableName);
    expect(oubliees).toEqual([]);
  });

  it("un joueur detache par le staff n'est pas rattache de nouveau", async () => {
    const depot = t.ds.getRepository(Joueur);
    const j = await depot.findOneByOrFail({ nom: "ALPHANOM5" });
    const equipeId = j.equipesAttachees[0];
    const ref = await t.compte({ login: "RALPHA", role: "referent", clubId: j.clubId });
    expect((await t.appel(ref)("DELETE", `/joueurs/equipe/${equipeId}/attach/${j.id}`)).statut).toBe(200);
    await t.app.get(DerivationService).rebuildAll();
    // Repasser par l'accueil et valider les equipes deja suivies n'y change rien non plus.
    expect((await t.appel(ref)("POST", "/accueil/equipes", { equipeIds: [equipeId] })).statut).toBe(201);
    expect((await depot.findOneByOrFail({ id: j.id })).equipesAttachees ?? []).toEqual([]);
  });

  it("un invite sans club n'ecrase pas une feuille deja importee, et ne lit pas le match", async () => {
    const connue = feuille("Lambda", "Mu");
    await importer(admin.jeton, connue);
    const r = await referentSansClub("RECRASE");
    jest
      .spyOn(t.app.get(FmiService) as any, "parseBuffer")
      .mockResolvedValue({ ...connue, equipe_recevante: "Pirate 1", score_recevant: 9 });
    const fd = new FormData();
    fd.append("file", new Blob(["%PDF-1.4\n"], { type: "application/pdf" }), "f.pdf");
    const url = `${(await t.app.getUrl()).replace("[::1]", "localhost")}/api/fmi/import?recompute=false`;
    const reponse = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${r.jeton}` }, body: fd });
    expect(reponse.status).toBe(201);
    expect(((await reponse.json()) as any).match).toBeNull();
    const enBase = await t.ds.getRepository(Match).findOneByOrFail({ numeroFmi: connue.numero_match });
    expect(enBase.scoreDom).toBe(1);
    expect(enBase.fmiImporteePar).not.toBe(r.user.id); // elle garde son auteur, et ne compte pas pour l'invite
    expect((await r.appeler("GET", "/accueil")).corps).toMatchObject({ feuilles: 0, clubs: [] });
    // L'administrateur sait qu'un invite attend.
    expect(await t.ds.getRepository(JournalAudit).countBy({ action: "alerte.club_choisi", utilisateurId: r.user.id })).toBe(1);
  });

  it("un club connu par les feuilles de quelqu'un d'autre attend la validation de l'administrateur", async () => {
    await importer(admin.jeton, feuille("Nu", "Xi"));
    const r = await referentSansClub("RVALIDE");
    await importer(r.jeton, feuille("Nu", "Omicron"));
    const nu = (await r.appeler("GET", "/accueil")).corps.clubs.find((c: any) => c.nom === "Nu").id;
    const refus = await r.appeler("POST", "/accueil/club", { clubId: nu });
    expect(refus.statut).toBe(409);
    expect(refus.corps.message).toContain("administrateur");
    expect(await t.ds.getRepository(JournalAudit).countBy({ action: "alerte.club_choisi", utilisateurId: r.user.id })).toBe(1);
    expect((await t.appel(admin)("PATCH", `/utilisateurs/${r.user.id}`, { clubId: nu })).statut).toBe(200);
    expect((await r.appeler("GET", "/accueil")).corps).toMatchObject({ club: { nom: "Nu" }, equipes: [{ feuilles: 2 }] });
  });

  it("un joueur connu d'ailleurs, ou un calendrier relie, demande aussi la validation", async () => {
    const r = await referentSansClub("RMUTE");
    await importer(admin.jeton, feuille("Pi", "Rho"));
    const f = feuille("Sigma", "Tau");
    f.compo_recevante[10] = joueur("Pi", 4); // meme licence qu'un joueur deja connu
    await importer(r.jeton, f);
    const clubs = (await r.appeler("GET", "/accueil")).corps.clubs;
    const id = (n: string) => clubs.find((c: any) => c.nom === n).id;
    expect((await r.appeler("POST", "/accueil/club", { clubId: id("Sigma") })).statut).toBe(409);
    const equipes = t.ds.getRepository(Equipe);
    await equipes.update({ clubId: id("Tau") }, { calendrierUrl: "https://exemple.test/calendrier" });
    expect((await r.appeler("POST", "/accueil/club", { clubId: id("Tau") })).statut).toBe(409);
    await equipes.update({ clubId: id("Tau") }, { calendrierUrl: null });
    expect((await r.appeler("POST", "/accueil/club", { clubId: id("Tau") })).statut).toBe(201);
  });

  it("deux referents ont des feuilles du meme club : aucun ne l'obtient sans l'administrateur", async () => {
    const [a, b] = [await referentSansClub("RDUEL1"), await referentSansClub("RDUEL2")];
    await importer(a.jeton, feuille("Theta", "Iota"));
    await importer(b.jeton, feuille("Theta", "Kappa"));
    const theta = (await a.appeler("GET", "/accueil")).corps.clubs.find((c: any) => c.nom === "Theta").id;
    const statuts = (await Promise.all([a, b].map((x) => x.appeler("POST", "/accueil/club", { clubId: theta })))).map((r) => r.statut);
    expect(statuts.sort()).toEqual([409, 409]);
  });

  it("un educateur ou un administrateur n'a pas d'accueil", async () => {
    const educ = await t.compte({ login: "EACCUEIL", role: "user", clubId: m.ol.id });
    expect((await t.appel(educ)("GET", "/accueil")).statut).toBe(403);
    expect((await t.appel(admin)("GET", "/accueil")).statut).toBe(403);
  });
});
