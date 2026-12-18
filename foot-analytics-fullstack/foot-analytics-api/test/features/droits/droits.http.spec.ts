// Droits des personnes : l'administrateur retrouve, exporte et efface un joueur ou un compte ; personne d'autre ne le peut.

import { Blessure } from "@/features/blessures/blessure.entity";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Tactique } from "@/features/tactiques/tactique.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("droits des personnes (HTTP)", () => {
  let t: AppTest;
  let m: Monde;
  let admin: { jeton: string; user: Utilisateur };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    admin = await t.compte({ login: "ADROITS1", role: "admin" });
    const { f, ds } = t;
    // Un joueur de OL Sud, lie a des feuilles, des blessures, une note, une presence et un plan de jeu.
    const j = await f.joueur({
      nom: "DEMANDEUR",
      prenom: "Alix",
      clubId: m.ol.id,
      licence: "LICDROIT1",
      commentaire: "prive",
      tailleCm: 175,
      dateNaissance: "2005-04-02",
    } as any);
    ids.joueur = j.id;
    ids.compo = (await f.compo({ matchId: m.m26.id, cote: "dom", nom: "DEMANDEUR", prenom: "Alix", licence: "LICDROIT1" })).id;
    ids.evt = (await f.evenement({ matchId: m.m26.id, type: "but", joueur: "DEMANDEUR Alix", equipe: "dom" })).id;
    const bles = ds.getRepository(Blessure);
    ids.blessure = (
      await bles.save(bles.create({ joueurId: j.id, clubId: m.ol.id, localisation: "Genou", dateDebut: "2026-09-01", statut: "Reprise" }))
    ).id;
    await ds
      .getRepository(Entrainement)
      .insert({ id: "seance-droits", equipeId: m.sen26.id, date: "2026-10-01", joueursPresents: [j.id, "autre-joueur"] } as any);
    ids.seance = "seance-droits";
    await ds.getRepository(Tactique).insert({
      id: "tactique-droits",
      equipeId: m.sen26.id,
      formation: "4-4-2",
      titulaires: [j.id, "autre-joueur"],
      remplacants: [],
      capitaineId: j.id,
    } as any);
    ids.tactique = "tactique-droits";
    // Un autre joueur du meme club, qui ne doit pas bouger.
    ids.autre = (await f.joueur({ nom: "VOISIN", prenom: "Zoe", clubId: m.ol.id, licence: "LICDROIT2" } as any)).id;
    // Un compte a effacer.
    ids.compte = (await t.compte({ login: "CDROITS01", role: "user", clubId: m.ol.id })).user.id;
  });
  afterAll(() => t.fermer());

  it("réservé à l'administrateur", async () => {
    const referent = await t.compte({ login: "RDROITS01", role: "referent", clubId: m.ol.id });
    const a = t.appel(referent);
    expect((await a("POST", "/droits/joueurs/recherche", { q: "demandeur" })).statut).toBe(403);
    expect((await a("GET", `/droits/joueurs/${ids.joueur}/export`)).statut).toBe(403);
    expect((await a("POST", `/droits/joueurs/${ids.joueur}/effacement`, { simulation: false })).statut).toBe(403);
    expect((await t.appel()("POST", "/droits/joueurs/recherche", { q: "demandeur" })).statut).toBe(401);
  });

  it("retrouve un joueur par nom, prénom ou licence ; refuse une recherche trop courte", async () => {
    const a = t.appel(admin);
    for (const q of ["demandeur", "ALIX", "LICDROIT1"]) {
      const r = await a("POST", "/droits/joueurs/recherche", { q });
      expect(r.statut).toBe(200);
      expect(r.corps.map((x: any) => x.id)).toContain(ids.joueur);
    }
    expect((await a("POST", "/droits/joueurs/recherche", { q: "d" })).statut).toBe(400);
  });

  it("exporte tout ce qui concerne le joueur, et laisse une trace", async () => {
    const r = await t.appel(admin)("GET", `/droits/joueurs/${ids.joueur}/export`);
    expect(r.statut).toBe(200);
    expect(r.corps.fiche).toMatchObject({ nom: "DEMANDEUR", licence: "LICDROIT1", commentaire: "prive" });
    expect(r.corps.blessures).toHaveLength(1);
    expect(r.corps.lignesDeFeuillesDeMatch.map((c: any) => c.id)).toContain(ids.compo);
    expect(r.corps.evenementsDeFeuillesDeMatch.map((e: any) => e.id)).toContain(ids.evt);
    expect(r.corps.seancesOuIlEstPresent).toHaveLength(1);
    expect(r.corps.plansDeJeuOuIlFigure).toHaveLength(1);
    expect(JSON.stringify(r.corps)).not.toContain("VOISIN");
    const trace = await t.ds.getRepository(JournalAudit).findOneBy({ action: "droits.export_joueur", cible: `joueur:${ids.joueur}` });
    expect(trace).not.toBeNull();
    expect(JSON.stringify(trace)).not.toContain("DEMANDEUR");
  });

  it("la simulation compte sans rien modifier", async () => {
    const r = await t.appel(admin)("POST", `/droits/joueurs/${ids.joueur}/effacement`, { simulation: true });
    expect(r.statut).toBe(200);
    expect(r.corps.simulation).toBe(true);
    expect(r.corps.bilan).toMatchObject({
      fiche: 1,
      blessures: 1,
      lignesDeFeuillesDeMatch: 1,
      evenementsDeFeuillesDeMatch: 1,
      seances: 1,
      plansDeJeu: 1,
    });
    expect((await t.ds.getRepository(Joueur).findOneBy({ id: ids.joueur }))?.nom).toBe("DEMANDEUR");
    expect(await t.ds.getRepository(Blessure).findOneBy({ id: ids.blessure })).not.toBeNull();
    // Sans corps, c'est aussi une simulation : jamais d'effacement par accident.
    const sans = await t.appel(admin)("POST", `/droits/joueurs/${ids.joueur}/effacement`, {});
    expect(sans.corps.simulation).toBe(true);
    expect((await t.ds.getRepository(Joueur).findOneBy({ id: ids.joueur }))?.nom).toBe("DEMANDEUR");
  });

  it("efface le joueur partout et pas les autres, puis ne trouve plus rien", async () => {
    const r = await t.appel(admin)("POST", `/droits/joueurs/${ids.joueur}/effacement`, { simulation: false });
    expect(r.statut).toBe(200);
    expect(r.corps.simulation).toBe(false);
    const ds = t.ds;
    expect(await ds.getRepository(Joueur).findOneBy({ id: ids.joueur })).toMatchObject({
      nom: "Anonyme",
      prenom: null,
      licence: null,
      commentaire: null,
      dateNaissance: null,
      tailleCm: null,
    });
    expect(await ds.getRepository(Blessure).findOneBy({ id: ids.blessure })).toBeNull();
    expect(await ds.getRepository(Composition).findOneBy({ id: ids.compo })).toMatchObject({ nom: "Anonyme", prenom: null, licence: null });
    expect((await ds.getRepository(EvenementMatch).findOneBy({ id: ids.evt }))?.joueur).toBe("Anonyme");
    expect((await ds.getRepository(Entrainement).findOneBy({ id: ids.seance }))?.joueursPresents).toEqual(["autre-joueur"]);
    const plan = await ds.getRepository(Tactique).findOneBy({ id: ids.tactique });
    expect(plan?.titulaires).toEqual(["", "autre-joueur"]);
    expect(plan?.capitaineId).toBeNull();
    expect((await ds.getRepository(Joueur).findOneBy({ id: ids.autre }))?.nom).toBe("VOISIN");
    const trace = await ds.getRepository(JournalAudit).findOneBy({ action: "droits.effacement_joueur", cible: `joueur:${ids.joueur}` });
    expect(trace).not.toBeNull();
    expect(JSON.stringify(trace)).not.toContain("DEMANDEUR");
    // Un second passage ne trouve plus rien a effacer.
    const second = await t.appel(admin)("POST", `/droits/joueurs/${ids.joueur}/effacement`, { simulation: true });
    expect(Object.values(second.corps.bilan as Record<string, number>).every((n) => n === 0)).toBe(true);
    expect((await t.appel(admin)("POST", "/droits/joueurs/recherche", { q: "LICDROIT1" })).corps).toHaveLength(0);
  });

  it("les jokers de recherche sont des caractères comme les autres", async () => {
    const a = t.appel(admin);
    expect((await a("POST", "/droits/joueurs/recherche", { q: "%%" })).corps).toHaveLength(0);
    expect((await a("POST", "/droits/joueurs/recherche", { q: "__" })).corps).toHaveLength(0);
    expect((await a("POST", "/droits/joueurs/recherche", { q: "d" })).statut).toBe(400);
  });

  it("un homonyme, un buteur et son passeur : on n'efface que la bonne personne et le bon champ", async () => {
    const a = t.appel(admin);
    const { f, ds } = t;
    const buteur = await f.joueur({ nom: "BUTEUR", prenom: "Hugo", clubId: m.ol.id, licence: "LICBUT001" } as any);
    // Un homonyme du meme club, avec une autre licence : sa ligne de feuille ne doit pas partir.
    await f.joueur({ nom: "BUTEUR", prenom: "Hugo", clubId: m.ol.id, licence: "LICBUT002" } as any);
    const mon = await f.compo({ matchId: m.m26.id, cote: "dom", nom: "BUTEUR", prenom: "Hugo", licence: "LICBUT001" });
    const homonyme = await f.compo({ matchId: m.m26.id, cote: "dom", nom: "BUTEUR", prenom: "Hugo", licence: "LICBUT002" });
    const sansLicence = await f.compo({ matchId: m.m26.id, cote: "dom", nom: "BUTEUR", prenom: "Hugo", licence: null as any });
    const passe = await f.evenement({
      matchId: m.m26.id,
      type: "but",
      joueur: "BUTEUR Hugo",
      joueur2: "PASSEUR Ines",
      equipe: "dom",
      motif: "frappe",
    } as any);
    const assist = await f.evenement({
      matchId: m.m26.id,
      type: "but",
      joueur: "AUTRE Marc",
      joueur2: "BUTEUR Hugo",
      equipe: "dom",
    } as any);

    const apercu = await a("POST", `/droits/joueurs/${buteur.id}/effacement`, { simulation: true });
    expect(apercu.corps.bilan.lignesDeFeuillesDeMatch).toBe(2); // sa licence + la ligne sans licence
    expect(apercu.corps.bilan.lignesReconnuesParLeNomSeulement).toBe(1);

    // L'export ne livre ni le nom de l'autre joueur ni le motif.
    const exp = await a("GET", `/droits/joueurs/${buteur.id}/export`);
    const texte = JSON.stringify(exp.corps.evenementsDeFeuillesDeMatch);
    expect(texte).not.toMatch(/PASSEUR|AUTRE|frappe/);
    expect(exp.corps.evenementsDeFeuillesDeMatch).toHaveLength(2);

    await a("POST", `/droits/joueurs/${buteur.id}/effacement`, { simulation: false });
    expect(await ds.getRepository(Composition).findOneBy({ id: mon.id })).toMatchObject({ nom: "Anonyme" });
    expect(await ds.getRepository(Composition).findOneBy({ id: sansLicence.id })).toMatchObject({ nom: "Anonyme" });
    expect(await ds.getRepository(Composition).findOneBy({ id: homonyme.id })).toMatchObject({ nom: "BUTEUR", licence: "LICBUT002" });
    const p = await ds.getRepository(EvenementMatch).findOneBy({ id: passe.id });
    expect(p).toMatchObject({ joueur: "Anonyme", joueur2: "PASSEUR Ines", motif: null });
    const q = await ds.getRepository(EvenementMatch).findOneBy({ id: assist.id });
    expect(q).toMatchObject({ joueur: "AUTRE Marc", joueur2: null });
  });

  it("joueur inconnu : 404", async () => {
    expect((await t.appel(admin)("GET", "/droits/joueurs/inconnu/export")).statut).toBe(404);
    expect((await t.appel(admin)("POST", "/droits/joueurs/inconnu/effacement", { simulation: true })).statut).toBe(404);
  });

  it("compte : export sans mot de passe, effacement, jamais un administrateur", async () => {
    const a = t.appel(admin);
    const trouve = await a("POST", "/droits/comptes/recherche", { q: "CDROITS01" });
    expect(trouve.corps.map((x: any) => x.id)).toContain(ids.compte);
    const exp = await a("GET", `/droits/comptes/${ids.compte}/export`);
    expect(exp.statut).toBe(200);
    expect(exp.corps.compte.login).toBe("CDROITS01");
    expect(typeof exp.corps.nombreDeSessions).toBe("number");
    expect(exp.corps.compte).not.toHaveProperty("versionJeton");
    expect(JSON.stringify(exp.corps)).not.toMatch(/passwordHash|"x"/);

    const apercu = await a("POST", `/droits/comptes/${ids.compte}/effacement`, { simulation: true });
    expect(apercu.corps.bilan.compte).toBe(1);
    expect(await t.ds.getRepository(Utilisateur).findOneBy({ id: ids.compte })).not.toBeNull();
    const reel = await a("POST", `/droits/comptes/${ids.compte}/effacement`, { simulation: false });
    expect(reel.statut).toBe(200);
    expect(await t.ds.getRepository(Utilisateur).findOneBy({ id: ids.compte })).toBeNull();
    expect(
      await t.ds.getRepository(JournalAudit).findOneBy({ action: "droits.effacement_compte", cible: `utilisateur:${ids.compte}` }),
    ).not.toBeNull();

    expect((await a("POST", `/droits/comptes/${admin.user.id}/effacement`, { simulation: false })).statut).toBe(400);
    expect(await t.ds.getRepository(Utilisateur).findOneBy({ id: admin.user.id })).not.toBeNull();
  });
});
