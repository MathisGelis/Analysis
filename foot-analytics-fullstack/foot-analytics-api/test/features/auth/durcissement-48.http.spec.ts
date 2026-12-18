// Durcissement (#48) : algorithme du jeton epingle, aucun mot de passe dans les journaux, dernier administrateur
// protege, limites de longueur des textes libres. Test face a l'API REELLE.

import { Logger } from "@nestjs/common";
import * as jwt from "jsonwebtoken";

import { AuthService } from "@/features/auth/auth.service";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";

const SECRET = process.env.JWT_SECRET || "dev-secret-foot-analytics-change-me";
const MDP_INITIAL = "Mot de passe initial de test 48";

describe("durcissement #48 (HTTP)", () => {
  let t: AppTest;

  beforeEach(async () => {
    t = await creerAppTest();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    return t.fermer();
  });

  describe("algorithme du jeton d'acces", () => {
    async function charge() {
      const { user, jeton } = await t.compte({ login: "AADMIN", role: "admin" });
      const { iat, exp, ...payload } = jwt.decode(jeton) as Record<string, unknown>;
      return { user, jeton, payload };
    }
    const me = (jeton: string) => t.appel({ jeton })("GET", "/auth/me");

    it("un jeton HS256 normal est accepte", async () => {
      const { jeton } = await charge();
      expect((await me(jeton)).statut).toBe(200);
    });

    it("un jeton signe en HS512 avec le meme secret est refuse (401)", async () => {
      const { payload } = await charge();
      const forge = jwt.sign(payload, SECRET, { algorithm: "HS512", expiresIn: 600 });
      expect((await me(forge)).statut).toBe(401);
    });

    it("un jeton sans signature (alg none) est refuse (401)", async () => {
      const { payload } = await charge();
      const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const forge = `${b64({ alg: "none", typ: "JWT" })}.${b64({ ...payload, exp: Math.floor(Date.now() / 1000) + 600 })}.`;
      expect((await me(forge)).statut).toBe(401);
    });

    it("AuthService.verify refuse HS512 et accepte le jeton qu'il a signe", async () => {
      const { user, payload } = await charge();
      const auth = t.app.get(AuthService);
      expect(() => auth.verify(jwt.sign(payload, SECRET, { algorithm: "HS512" }))).toThrow();
      expect(auth.verify(auth.sign(user))).toMatchObject({ sub: user.id });
    });
  });

  describe("compte administrateur initial et journaux", () => {
    function espionner() {
      const lignes: string[] = [];
      for (const niveau of ["log", "warn", "error", "debug", "verbose", "fatal"] as const) {
        jest.spyOn(Logger.prototype, niveau).mockImplementation((...args: unknown[]) => {
          lignes.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
        });
      }
      return lignes;
    }
    async function amorcer(env: { production: boolean; mdp?: string }) {
      const avant = { node: process.env.NODE_ENV, mdp: process.env.ADMIN_INITIAL_PASSWORD };
      if (env.production) process.env.NODE_ENV = "production";
      if (env.mdp === undefined) delete process.env.ADMIN_INITIAL_PASSWORD;
      else process.env.ADMIN_INITIAL_PASSWORD = env.mdp;
      try {
        await t.app.get(AuthService).bootstrapAdmin();
      } finally {
        process.env.NODE_ENV = avant.node;
        if (avant.mdp === undefined) delete process.env.ADMIN_INITIAL_PASSWORD;
        else process.env.ADMIN_INITIAL_PASSWORD = avant.mdp;
      }
    }
    const admins = () => t.ds.getRepository(Utilisateur).count({ where: { login: "AADMIN" } });

    it("production avec ADMIN_INITIAL_PASSWORD : admin cree, mot de passe accepte, absent des journaux", async () => {
      const lignes = espionner();
      await amorcer({ production: true, mdp: MDP_INITIAL });
      expect(await admins()).toBe(1);
      const r = await t.appel()("POST", "/auth/login", { login: "AADMIN", password: MDP_INITIAL });
      expect(r.statut).toBe(201);
      expect(r.corps.user).toMatchObject({ role: "admin", mustChangePassword: true });
      expect(lignes.join("\n")).not.toContain(MDP_INITIAL);
    });

    it("production sans ADMIN_INITIAL_PASSWORD : aucun admin cree, un avertissement sans mot de passe est journalise", async () => {
      const lignes = espionner();
      await amorcer({ production: true });
      expect(await admins()).toBe(0);
      expect(
        (Logger.prototype.warn as jest.Mock).mock.calls.length + (Logger.prototype.error as jest.Mock).mock.calls.length,
      ).toBeGreaterThan(0);
      expect(lignes.length).toBeGreaterThan(0);
      // Aucun mot de passe temporaire (format xxxx-xxxx-xxxx-xxxx) dans les journaux.
      expect(lignes.join("\n")).not.toMatch(/\S{4}-\S{4}-\S{4}-\S{4}/);
    });

    it("hors production sans ADMIN_INITIAL_PASSWORD : admin cree, mot de passe genere journalise une seule fois et utilisable", async () => {
      const lignes = espionner();
      await amorcer({ production: false });
      expect(await admins()).toBe(1);
      const admin = await t.ds.getRepository(Utilisateur).findOneByOrFail({ login: "AADMIN" });
      expect(admin.passwordHash).not.toBe("");
      const motifs = lignes.map((l) => l.match(/\S{4}-\S{4}-\S{4}-\S{4}/)?.[0]).filter(Boolean) as string[];
      expect(motifs).toHaveLength(1);
      const r = await t.appel()("POST", "/auth/login", { login: "AADMIN", password: motifs[0] });
      expect(r.statut).toBe(201);
      expect(r.corps.user).toMatchObject({ role: "admin", mustChangePassword: true });
    });
  });

  describe("dernier administrateur", () => {
    const corps = { role: "user", clubId: "" };

    it("retirer le role admin au seul administrateur est refuse", async () => {
      const club = await t.f.club("OL Sud");
      const admin = await t.compte({ login: "AADMIN", role: "admin" });
      const r = await t.appel(admin)("PATCH", `/utilisateurs/${admin.user.id}`, { ...corps, clubId: club.id });
      expect([400, 409]).toContain(r.statut);
      expect((await t.ds.getRepository(Utilisateur).findOneByOrFail({ id: admin.user.id })).role).toBe("admin");
    });

    it("un seul PATCH {role: user, actif: false} sur le seul administrateur actif est refuse (400) ; avec deux admins actifs il passe", async () => {
      const club = await t.f.club("OL Sud");
      const a = await t.compte({ login: "AADMIN", role: "admin" });
      const corps = { role: "user", actif: false, clubId: club.id };
      const seul = await t.appel(a)("PATCH", `/utilisateurs/${a.user.id}`, corps);
      expect(seul.statut).toBe(400);
      const inchange = await t.ds.getRepository(Utilisateur).findOneByOrFail({ id: a.user.id });
      expect(inchange.role).toBe("admin");
      expect(inchange.desactiveLe).toBeNull();
      const b = await t.compte({ login: "BADMIN", role: "admin" });
      expect((await t.appel(a)("PATCH", `/utilisateurs/${b.user.id}`, corps)).statut).toBe(200);
      const modifie = await t.ds.getRepository(Utilisateur).findOneByOrFail({ id: b.user.id });
      expect(modifie.role).toBe("user");
      expect(modifie.desactiveLe).not.toBeNull();
    });

    it("supprimer le seul administrateur est refuse", async () => {
      const admin = await t.compte({ login: "AADMIN", role: "admin" });
      const r = await t.appel(admin)("DELETE", `/utilisateurs/${admin.user.id}`);
      expect([400, 409]).toContain(r.statut);
      expect(await t.ds.getRepository(Utilisateur).countBy({ id: admin.user.id })).toBe(1);
    });

    it("avec deux administrateurs, on retire le role a un compte et on en supprime un autre ; le dernier reste protege", async () => {
      const club = await t.f.club("OL Sud");
      const a = await t.compte({ login: "AADMIN", role: "admin" });
      const b = await t.compte({ login: "BADMIN", role: "admin" });
      const c = await t.compte({ login: "CADMIN", role: "admin" });
      const appel = t.appel(a);
      expect((await appel("PATCH", `/utilisateurs/${b.user.id}`, { role: "user", clubId: club.id })).statut).toBe(200);
      expect((await appel("DELETE", `/utilisateurs/${c.user.id}`)).statut).toBe(200);
      // Il ne reste que A : le dernier est protege.
      expect([400, 409]).toContain((await appel("DELETE", `/utilisateurs/${a.user.id}`)).statut);
    });
  });

  describe("validation des comptes", () => {
    it("equipeIds avec des valeurs non textuelles : 400 (creation et modification)", async () => {
      const club = await t.f.club("OL Sud");
      const admin = await t.compte({ login: "AADMIN", role: "admin" });
      const cible = await t.compte({ login: "EEDUC", role: "user", clubId: club.id });
      const a = t.appel(admin);
      expect(
        (await a("POST", "/utilisateurs", { prenom: "Jean", nom: "Petit", role: "user", clubId: club.id, equipeIds: [1] })).statut,
      ).toBe(400);
      expect((await a("PATCH", `/utilisateurs/${cible.user.id}`, { equipeIds: [1] })).statut).toBe(400);
    });

    it("prenom ou nom trop longs : 400 ; valeurs normales : 201", async () => {
      const club = await t.f.club("OL Sud");
      const admin = await t.compte({ login: "AADMIN", role: "admin" });
      const a = t.appel(admin);
      const long = "A".repeat(101);
      expect((await a("POST", "/utilisateurs", { prenom: long, nom: "Petit", role: "user", clubId: club.id })).statut).toBe(400);
      expect((await a("POST", "/utilisateurs", { prenom: "Jean", nom: long, role: "user", clubId: club.id })).statut).toBe(400);
      expect((await a("POST", "/utilisateurs", { prenom: "Jean", nom: "Petit", role: "user", clubId: club.id })).statut).toBe(201);
      const cible = await t.compte({ login: "EEDUC", role: "user", clubId: club.id });
      expect((await a("PATCH", `/utilisateurs/${cible.user.id}`, { prenom: long })).statut).toBe(400);
      expect((await a("PATCH", `/utilisateurs/${cible.user.id}`, { nom: long })).statut).toBe(400);
    });
  });

  describe("limites des textes libres", () => {
    it("blessure : aucun texte libre ni valeur hors liste (zone, statut), pas de gravite", async () => {
      const club = await t.f.club("OL Sud");
      const joueur = await t.f.joueur({ nom: "GENERE", prenom: "Alex", clubId: club.id } as any);
      const admin = await t.compte({ login: "AADMIN", role: "admin" });
      const corps = (extra: object) => ({
        joueurId: joueur.id,
        localisation: "Dos",
        dateDebut: "2026-10-10",
        statut: "Indisponible",
        forcer: true,
        ...extra,
      });
      const a = t.appel(admin);
      expect((await a("POST", "/blessures", corps({ localisation: "Ligament croise gauche" }))).statut).toBe(400); // une structure vaut diagnostic
      expect((await a("POST", "/blessures", corps({ localisation: "Rupture du ligament croise anterieur" }))).statut).toBe(400);
      expect((await a("POST", "/blessures", corps({ statut: "Suspendu" }))).statut).toBe(400); // reserve a l'application
      const ok = await a("POST", "/blessures", corps({ localisation: "Genou gauche", gravite: "Moyenne" }));
      expect(ok.statut).toBe(201);
      expect(ok.corps).not.toHaveProperty("gravite"); // la gravite n'existe plus : ecartee, ni stockee ni rendue
      // Un champ de texte libre n'existe plus : il n'est ni accepte ni conserve.
      const avecTexte = await a("PATCH", `/blessures/${ok.corps.id}`, { details: "IRM prevu, diagnostic ..." });
      expect(avecTexte.corps).not.toHaveProperty("details");
    });

    it("joueur : commentaire de 201 caracteres -> 400, de 200 -> accepte (#117 : court, sans sante)", async () => {
      const club = await t.f.club("OL Sud");
      const joueur = await t.f.joueur({ nom: "GENERE", prenom: "Alex", clubId: club.id } as any);
      const admin = await t.compte({ login: "AADMIN", role: "admin" });
      const a = t.appel(admin);
      expect((await a("PATCH", `/joueurs/${joueur.id}`, { commentaire: "c".repeat(201) })).statut).toBe(400);
      expect((await a("PATCH", `/joueurs/${joueur.id}`, { commentaire: "c".repeat(200) })).statut).toBe(200);
    });

    it("theme de seance > 120, consignes de plan de jeu > 600, commentaire de note > 300 : refuses (#117)", async () => {
      const { validate } = await import("class-validator");
      const { plainToInstance } = await import("class-transformer");
      const { EnregistrerTactiqueDto } = await import("@/features/tactiques/tactiques.dto");
      const { NoteJoueurDto } = await import("@/features/apres-match/apres-match.dto");
      const { CreateEntrainementDto } = await import("@/features/entrainements/entrainements.dto");
      const dto = async (cls: any, v: object) => (await validate(plainToInstance(cls, v), { skipMissingProperties: true })).length;
      expect(await dto(EnregistrerTactiqueDto, { notes: "n".repeat(601) })).toBeGreaterThan(0);
      expect(await dto(EnregistrerTactiqueDto, { notes: "n".repeat(600) })).toBe(0);
      expect(await dto(NoteJoueurDto, { commentaire: "n".repeat(301) })).toBeGreaterThan(0);
      expect(await dto(NoteJoueurDto, { commentaire: "n".repeat(300) })).toBe(0);
      expect(await dto(CreateEntrainementDto, { theme: "t".repeat(121) })).toBeGreaterThan(0);
      expect(await dto(CreateEntrainementDto, { theme: "t".repeat(120) })).toBe(0);
    });
  });
});
