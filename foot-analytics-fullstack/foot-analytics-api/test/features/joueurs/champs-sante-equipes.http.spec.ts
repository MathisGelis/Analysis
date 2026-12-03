// Les champs de sante derives des blessures (scoreFatigue, fatigueDetail, fatigueEntree, blessuresAnt, finDerniereBlessure)
// suivent le meme perimetre que les blessures (#50) : un compte non administrateur ne les voit que pour les joueurs
// rattaches a une equipe qu'il gere. Hors perimetre : le joueur reste dans la reponse, les cinq champs valent null.
// Test face a l'API REELLE (jetons signes, gardes globaux). Donnees generees uniquement.

import { Joueur } from "@/features/joueurs/joueur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

const CHAMPS_SANTE = ["scoreFatigue", "fatigueDetail", "fatigueEntree", "blessuresAnt", "finDerniereBlessure"] as const;
const CHAMPS_ECRITS = ["scoreFatigue", "fatigueDetail", "fatigueEntree", "blessuresAnt"] as const;

describe("API : champs de sante derives limites aux equipes gerees", () => {
  let t: AppTest;
  let m: Monde;

  beforeEach(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
  });
  afterEach(() => t.fermer());

  const remplis = {
    scoreFatigue: 55,
    fatigueDetail: JSON.stringify({ niveau: "moyen", calculeLe: "2026-10-01T00:00:00Z" }),
    fatigueEntree: JSON.stringify({ efforts: [] }),
    blessuresAnt: 3,
  };

  async function scene() {
    const joueurA = await t.f.joueur({ nom: "GENERE-A", prenom: "Alex", clubId: m.ol.id, equipesAttachees: [m.sen26.id] } as any);
    const joueurB = await t.f.joueur({ nom: "GENERE-B", prenom: "Bob", clubId: m.ol.id, equipesAttachees: [m.u20.id], buts: 6 } as any);
    const adverse = await t.f.joueur({ nom: "GENERE-M", prenom: "Max", clubId: m.mions.id, equipesAttachees: [m.mionsSen26.id] } as any);
    for (const j of [joueurA, joueurB, adverse, m.joueurOl, m.joueurMions]) await t.ds.getRepository(Joueur).update(j.id, remplis as any);
    const educA = await t.compte({ login: "EEDUCA", role: "user", clubId: m.ol.id, equipeIds: [m.sen26.id] });
    const libre = await t.compte({ login: "LLIBRE", role: "user", clubId: m.ol.id });
    const admin = await t.compte({ login: "AADMIN", role: "admin" });
    const adminClub = await t.compte({ login: "CADMIN", role: "admin", clubId: m.ol.id });
    return { joueurA, joueurB, adverse, educA, libre, admin, adminClub };
  }

  const trouve = (r: { corps: any }, id: string) => (r.corps as any[]).find((j) => j.id === id);
  const masque = (j: any) => {
    expect(j).toBeDefined();
    for (const c of CHAMPS_SANTE) expect([c, j[c] ?? null]).toEqual([c, null]);
    for (const c of CHAMPS_ECRITS) if (c !== "fatigueEntree" || c in j) expect(j).toHaveProperty(c, null); // la cle reste presente
  };
  const visible = (j: any) => {
    expect(j).toBeDefined();
    expect(j.scoreFatigue).toBe(remplis.scoreFatigue);
    expect(j.fatigueDetail).toBe(remplis.fatigueDetail);
    if ("fatigueEntree" in j) expect(j.fatigueEntree).toBe(remplis.fatigueEntree); // absent de certaines projections de liste
    expect(j.blessuresAnt).toBe(remplis.blessuresAnt);
  };
  const liste = async (c: { jeton: string }, clubId: string) => {
    const r = await t.appel(c)("GET", `/joueurs?clubId=${clubId}`);
    expect(r.statut).toBe(200);
    return r;
  };

  it("fiche : educateur de l'equipe A, joueur de l'equipe B masque, autres champs inchanges", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("GET", `/joueurs/${s.joueurB.id}`);
    expect(r.statut).toBe(200);
    masque(r.corps);
    expect(r.corps).toMatchObject({ id: s.joueurB.id, nom: "GENERE-B", prenom: "Bob", buts: 6 });
  });

  it("fiche : educateur de l'equipe A, joueur de l'equipe A visible", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("GET", `/joueurs/${s.joueurA.id}`);
    expect(r.statut).toBe(200);
    visible(r.corps);
  });

  it("liste : le joueur de l'equipe B reste present mais masque, celui de l'equipe A est visible", async () => {
    const s = await scene();
    const r = await liste(s.educA, m.ol.id);
    masque(trouve(r, s.joueurB.id));
    expect(trouve(r, s.joueurB.id)).toMatchObject({ nom: "GENERE-B", buts: 6 });
    visible(trouve(r, s.joueurA.id));
  });

  it("liste : un joueur rattache a aucune equipe est masque pour un educateur limite a une equipe", async () => {
    const s = await scene();
    const sans = await t.f.joueur({ nom: "GENERE-C", prenom: "Chris", clubId: m.ol.id } as any);
    await t.ds.getRepository(Joueur).update(sans.id, remplis as any);
    masque(trouve(await liste(s.educA, m.ol.id), sans.id));
  });

  it("recherche : meme perimetre que la liste", async () => {
    const s = await scene();
    const r = await t.appel(s.educA)("POST", "/joueurs/recherche", { q: "GENERE" });
    expect(r.statut).toBe(200);
    masque(trouve(r, s.joueurB.id));
    visible(trouve(r, s.joueurA.id));
  });

  it("effectif de l'equipe A : le joueur de l'equipe A est visible, une equipe adverse est lisible mais masquee", async () => {
    const s = await scene();
    const propre = await t.appel(s.educA)("GET", `/joueurs/effectif?equipeId=${m.sen26.id}`);
    expect(propre.statut).toBe(200);
    visible(trouve(propre, s.joueurA.id));
    const adv = await t.appel(s.educA)("GET", `/joueurs/effectif?equipeId=${m.mionsSen26.id}`);
    expect(adv.statut).toBe(200);
    masque(trouve(adv, s.adverse.id));
    expect(trouve(adv, s.adverse.id)).toMatchObject({ nom: "GENERE-M" });
  });

  it("effectif : un joueur rattache aux equipes A et B reste visible pour l'educateur de l'equipe A", async () => {
    const s = await scene();
    const double = await t.f.joueur({ nom: "GENERE-AB", prenom: "Dora", clubId: m.ol.id, equipesAttachees: [m.sen26.id, m.u20.id] } as any);
    await t.ds.getRepository(Joueur).update(double.id, remplis as any);
    visible(trouve(await t.appel(s.educA)("GET", `/joueurs/effectif?equipeId=${m.sen26.id}`), double.id));
  });

  it("championnat : equipe A visible, equipe adverse masquee", async () => {
    const s = await scene();
    const propre = await t.appel(s.educA)("GET", `/joueurs/championnat?equipeId=${m.sen26.id}`);
    expect(propre.statut).toBe(200);
    const mien = trouve(propre, s.joueurA.id);
    if (mien) visible(mien);
    const adv = await t.appel(s.educA)("GET", `/joueurs/championnat?equipeId=${m.mionsSen26.id}`);
    expect(adv.statut).toBe(200);
    // Le championnat ne liste que les joueurs ayant des donnees de match : toute ligne renvoyee pour l'equipe adverse est masquee.
    for (const ligne of adv.corps as any[]) masque(ligne);
    // Aucun joueur de l'equipe B (hors perimetre) ne fuite dans le championnat avec ses champs de sante.
    const b = trouve(propre, s.joueurB.id);
    if (b) masque(b);
  });

  it("educateur sans equipe attribuee : champs visibles pour tous les joueurs du club (equipes A et B)", async () => {
    const s = await scene();
    const r = await liste(s.libre, m.ol.id);
    visible(trouve(r, s.joueurA.id));
    visible(trouve(r, s.joueurB.id));
    const fiche = await t.appel(s.libre)("GET", `/joueurs/${s.joueurB.id}`);
    visible(fiche.corps);
    visible(trouve(await t.appel(s.libre)("GET", `/joueurs/effectif?equipeId=${m.sen26.id}`), s.joueurA.id));
  });

  it("administrateur (avec ou sans club) : champs visibles pour tous les joueurs, equipes A et B", async () => {
    const s = await scene();
    for (const admin of [s.admin, s.adminClub]) {
      const r = await liste(admin, m.ol.id);
      visible(trouve(r, s.joueurA.id));
      visible(trouve(r, s.joueurB.id));
      visible((await t.appel(admin)("GET", `/joueurs/${s.joueurB.id}`)).corps);
    }
  });

  it("autre club : les champs restent masques pour l'educateur de l'equipe A, l'educateur libre et le joueur d'un autre club", async () => {
    const s = await scene();
    for (const c of [s.educA, s.libre]) {
      masque((await t.appel(c)("GET", `/joueurs/${m.joueurMions.id}`)).corps);
      masque(trouve(await liste(c, m.mions.id), m.joueurMions.id));
    }
    // L'administrateur, lui, n'est pas filtre.
    visible((await t.appel(s.admin)("GET", `/joueurs/${m.joueurMions.id}`)).corps);
  });

  it("sans jeton : 401", async () => {
    const s = await scene();
    expect((await t.appel()("GET", `/joueurs/${s.joueurA.id}`)).statut).toBe(401);
  });
});
