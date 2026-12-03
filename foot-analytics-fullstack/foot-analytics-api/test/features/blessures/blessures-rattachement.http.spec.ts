// Rattachement des joueurs aux equipes : il ne doit pas contourner la limite des blessures a l'equipe geree.
// Un educateur de l'equipe A ne peut ni rattacher, ni detacher, ni saisir de stats pour un joueur de l'equipe B.

import { Blessure } from "@/features/blessures/blessure.entity";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("API : rattachement des joueurs et blessures", () => {
  let t: AppTest;
  let m: Monde;

  beforeEach(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterEach(() => t.fermer());

  const ids = (r: { corps: any }) => (r.corps as { id: string }[]).map((x) => x.id).sort();

  async function scene() {
    const joueurB = await t.f.joueur({
      nom: "GENERE-B",
      prenom: "Bob",
      clubId: m.ol.id,
      equipesAttachees: [m.u20.id],
      licence: "LICGEN0B",
    } as any);
    const repo = t.ds.getRepository(Blessure);
    const blessureB = await repo.save(
      repo.create({ joueurId: joueurB.id, clubId: m.ol.id, localisation: "Hanche", dateDebut: "2026-10-01", statut: "Indisponible" }),
    );
    const educA = await t.compte({ login: "EEDUCA", role: "user", clubId: m.ol.id, equipeIds: [m.sen26.id] });
    return { joueurB, blessureB, educA };
  }
  const equipesDe = async (id: string) => (await t.ds.getRepository(Joueur).findOneByOrFail({ id })).equipesAttachees;
  const traces = (action: string) => t.ds.getRepository(JournalAudit).find({ where: { action } });

  it("rattacher un joueur de l'equipe B a l'equipe A : 404, et ses blessures restent illisibles", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${s.joueurB.id}`);
    expect(r.statut).toBe(404);
    expect(await equipesDe(s.joueurB.id)).toEqual([m.u20.id]);
    expect((await t.appel(s.educA)("GET", `/blessures/${s.blessureB.id}`)).statut).toBe(404);
    expect(ids(await t.appel(s.educA)("GET", `/blessures?joueurId=${s.joueurB.id}`))).toEqual([]);
  });

  it("detacher un joueur de l'equipe B par un educateur de l'equipe A : 404, rien ne change", async () => {
    const s = await scene();
    // Passer par l'equipe B elle-meme : refuse des la route (equipe non geree, 403 existant).
    expect((await t.appel(s.educA)("DELETE", `/joueurs/equipe/${m.u20.id}/attach/${s.joueurB.id}`)).statut).toBe(403);
    expect((await t.appel(s.educA)("DELETE", `/joueurs/equipe/${m.sen26.id}/attach/${s.joueurB.id}`)).statut).toBe(404);
    expect(await equipesDe(s.joueurB.id)).toEqual([m.u20.id]);
  });

  it("saisir des stats pour un joueur de l'equipe B : 404 et rien n'est ecrit", async () => {
    const s = await scene();
    const avant = await t.ds.getRepository(Joueur).findOneByOrFail({ id: s.joueurB.id });
    const r = await t.appel(s.educA)("PUT", `/joueurs/${s.joueurB.id}/stats-equipe/${m.sen26.id}`, { buts: 7 });
    expect(r.statut).toBe(404);
    expect(await t.ds.getRepository(Joueur).findOneByOrFail({ id: s.joueurB.id })).toEqual(avant);
  });

  it("rattacher un joueur sans equipe a une equipe geree fonctionne et est trace sans donnee personnelle", async () => {
    const s = await scene();
    const sans = await t.f.joueur({ nom: "GENERE-E", prenom: "Eli", clubId: m.ol.id, licence: "LICGEN0E" } as any);
    expect((await t.appel(s.educA)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${sans.id}`)).statut).toBe(201);
    expect(await equipesDe(sans.id)).toEqual([m.sen26.id]);

    const lignes = await traces("joueur.rattachement_equipe");
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({ utilisateurId: s.educA.user.id, cible: `joueur:${sans.id}`, details: { equipeId: m.sen26.id } });
    expect(JSON.stringify(lignes[0])).not.toMatch(/GENERE|Eli|LICGEN/);

    expect((await t.appel(s.educA)("DELETE", `/joueurs/equipe/${m.sen26.id}/attach/${sans.id}`)).statut).toBe(200);
    const detaches = await traces("joueur.detachement_equipe");
    expect(detaches).toHaveLength(1);
    expect(detaches[0]).toMatchObject({ cible: `joueur:${sans.id}`, details: { equipeId: m.sen26.id } });
    expect(JSON.stringify(detaches[0])).not.toMatch(/GENERE|Eli|LICGEN/);
  });

  it("un administrateur rattache n'importe quel joueur a une equipe", async () => {
    const s = await scene();
    const admin = await t.compte({ login: "AADMIN", role: "admin", clubId: m.ol.id });
    expect((await t.appel(admin)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${s.joueurB.id}`)).statut).toBe(201);
    expect(await equipesDe(s.joueurB.id)).toEqual(expect.arrayContaining([m.u20.id, m.sen26.id]));
  });

  it("rattacher un joueur d'un autre club : 403", async () => {
    const s = await scene();
    expect((await t.appel(s.educA)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${m.joueurMions.id}`)).statut).toBe(403);
    expect((await t.appel(s.educA)("DELETE", `/joueurs/equipe/${m.sen26.id}/attach/${m.joueurMions.id}`)).statut).toBe(403);
    expect((await equipesDe(m.joueurMions.id)) ?? []).toEqual([]);
  });

  it("correspondance exacte : un id d'equipe qui contient ou prefixe un id gere ne donne aucun acces", async () => {
    const s = await scene();
    const faux = [`${m.sen26.id}x`, `x${m.sen26.id}`, m.sen26.id.slice(0, 20)];
    const repo = t.ds.getRepository(Blessure);
    const cachees: string[] = [];
    for (const [i, idEquipe] of faux.entries()) {
      // Une equipe de niveau different (non geree par l'educateur) dont l'id ressemble a celui de l'equipe geree.
      if (idEquipe !== m.sen26.id.slice(0, 20)) {
        await t.f.equipe({
          id: idEquipe,
          clubId: m.ol.id,
          saisonId: m.s26.id,
          nom: `U17 R1 Poule ${i}`,
          categorie: "U17",
          division: "R1",
          poule: `${i}`,
        } as any);
      }
      const j = await t.f.joueur({ nom: `GENERE-F${i}`, prenom: "Fab", clubId: m.ol.id, equipesAttachees: [idEquipe] } as any);
      const b = await repo.save(
        repo.create({ joueurId: j.id, clubId: m.ol.id, localisation: `Zone${i}`, dateDebut: "2026-10-05", statut: "Indisponible" }),
      );
      cachees.push(b.id);
      expect((await t.appel(s.educA)("GET", `/blessures/${b.id}`)).statut).toBe(404);
      expect((await t.appel(s.educA)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${j.id}`)).statut).toBe(404);
    }
    const liste = ids(await t.appel(s.educA)("GET", "/blessures"));
    for (const id of cachees) expect(liste).not.toContain(id);
  });
});
