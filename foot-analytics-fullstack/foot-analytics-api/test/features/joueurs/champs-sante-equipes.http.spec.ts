// Les champs de sante derives des blessures (scoreFatigue, fatigueDetail, fatigueEntree, blessuresAnt, finDerniereBlessure)
// suivent le meme perimetre que les blessures (#50) : un compte non administrateur ne les voit que pour les joueurs
// rattaches a une equipe qu'il gere. Hors perimetre : le joueur reste dans la reponse, les cinq champs valent null.
// Test face a l'API REELLE (jetons signes, gardes globaux). Donnees generees uniquement.

import { Joueur } from "@/features/joueurs/joueur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

// finDerniereBlessure n'est ni une colonne ni une propriete des reponses joueur (elle ne vit que dans le JSON `fatigueEntree`) :
// on verifie qu'elle n'apparait jamais avec une valeur. Les quatre autres champs sont des proprietes de la reponse.
// L'effectif (`GET /joueurs/effectif`) est une projection qui n'a pas `fatigueEntree` ; toutes les autres routes l'ont.
const CLES = ["scoreFatigue", "fatigueDetail", "fatigueEntree", "blessuresAnt"] as const;
const CLES_EFFECTIF = ["scoreFatigue", "fatigueDetail", "blessuresAnt"] as const;
type Cle = (typeof CLES)[number];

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
  const masque = (j: any, cles: readonly Cle[] = CLES) => {
    expect(j).toBeDefined();
    for (const c of cles) expect(j).toHaveProperty(c, null); // la cle reste presente, a null
    if (cles === CLES) expect(Object.keys(j)).toEqual(expect.arrayContaining([...CLES]));
    else expect(j).not.toHaveProperty("fatigueEntree");
    expect(j.finDerniereBlessure ?? null).toBeNull();
  };
  const visible = (j: any, cles: readonly Cle[] = CLES) => {
    expect(j).toBeDefined();
    for (const c of cles) expect([c, j[c]]).toEqual([c, remplis[c]]);
    if (cles !== CLES) expect(j).not.toHaveProperty("fatigueEntree");
    expect(j.finDerniereBlessure ?? null).toBeNull();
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
    visible(trouve(propre, s.joueurA.id), CLES_EFFECTIF);
    const adv = await t.appel(s.educA)("GET", `/joueurs/effectif?equipeId=${m.mionsSen26.id}`);
    expect(adv.statut).toBe(200);
    masque(trouve(adv, s.adverse.id), CLES_EFFECTIF);
    expect(trouve(adv, s.adverse.id)).toMatchObject({ nom: "GENERE-M" });
  });

  it("effectif : un joueur rattache aux equipes A et B reste visible pour l'educateur de l'equipe A", async () => {
    const s = await scene();
    const double = await t.f.joueur({ nom: "GENERE-AB", prenom: "Dora", clubId: m.ol.id, equipesAttachees: [m.sen26.id, m.u20.id] } as any);
    await t.ds.getRepository(Joueur).update(double.id, remplis as any);
    visible(trouve(await t.appel(s.educA)("GET", `/joueurs/effectif?equipeId=${m.sen26.id}`), double.id), CLES_EFFECTIF);
  });

  /** Feuille de match de la saison actuelle : les trois joueurs generes y figurent, le championnat les liste. */
  async function seedChampionnat(s: Awaited<ReturnType<typeof scene>>) {
    await t.f.compo({ matchId: m.m26.id, cote: "dom", nom: "GENERE-A", prenom: "Alex", numero: 7 } as any);
    await t.f.compo({ matchId: m.m26.id, cote: "dom", nom: "GENERE-B", prenom: "Bob", numero: 8 } as any);
    await t.f.compo({ matchId: m.m26.id, cote: "ext", nom: "GENERE-M", prenom: "Max", numero: 9 } as any);
    return s;
  }

  // Le championnat est une projection de statistiques : il ne porte que `scoreFatigue` et `fatigueDetail`, toujours a null
  // (jamais de donnee de sante, quel que soit le compte). Les cles restent presentes et les joueurs listes.
  it("championnat : aucune donnee de sante n'en sort, ni pour l'equipe A ni pour une equipe adverse, ni pour l'administrateur", async () => {
    const s = await seedChampionnat(await scene());
    for (const [compte, equipeId] of [
      [s.educA, m.sen26.id],
      [s.educA, m.mionsSen26.id],
      [s.admin, m.sen26.id],
      [s.admin, m.mionsSen26.id],
    ] as const) {
      const r = await t.appel(compte)("GET", `/joueurs/championnat?equipeId=${equipeId}`);
      expect(r.statut).toBe(200);
      expect((r.corps as any[]).length).toBeGreaterThan(0);
      for (const ligne of r.corps as any[]) {
        expect(ligne).toHaveProperty("scoreFatigue", null);
        expect(ligne).toHaveProperty("fatigueDetail", null);
        expect(ligne).not.toHaveProperty("fatigueEntree", expect.anything());
      }
    }
    const adv = await t.appel(s.educA)("GET", `/joueurs/championnat?equipeId=${m.mionsSen26.id}`);
    expect(trouve(adv, s.adverse.id)).toMatchObject({ nom: "GENERE-M", scoreFatigue: null });
  });

  it("educateur sans equipe attribuee : champs visibles pour tous les joueurs du club (equipes A et B)", async () => {
    const s = await scene();
    const r = await liste(s.libre, m.ol.id);
    visible(trouve(r, s.joueurA.id));
    visible(trouve(r, s.joueurB.id));
    const fiche = await t.appel(s.libre)("GET", `/joueurs/${s.joueurB.id}`);
    visible(fiche.corps);
    visible(trouve(await t.appel(s.libre)("GET", `/joueurs/effectif?equipeId=${m.sen26.id}`), s.joueurA.id), CLES_EFFECTIF);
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

  describe("ecritures : PATCH, POST, rattachement, detachement, creation dans l'equipe", () => {
    it("PATCH d'un joueur de l'equipe B par l'educateur A : 404, rien n'est modifie ni divulgue", async () => {
      const s = await scene();
      const r = await t.appel(s.educA)("PATCH", `/joueurs/${s.joueurB.id}`, { commentaire: "piratage" });
      expect(r.statut).toBe(404);
      expect(JSON.stringify(r.corps)).not.toContain("GENERE-B");
      expect((await t.ds.getRepository(Joueur).findOneByOrFail({ id: s.joueurB.id })).commentaire).not.toBe("piratage");
    });

    it("PATCH d'un joueur d'un autre club : 403", async () => {
      const s = await scene();
      expect((await t.appel(s.educA)("PATCH", `/joueurs/${s.adverse.id}`, { commentaire: "x" })).statut).toBe(403);
    });

    it("PATCH d'un joueur de l'equipe A : accepte, reponse avec les champs de sante visibles", async () => {
      const s = await scene();
      const r = await t.appel(s.educA)("PATCH", `/joueurs/${s.joueurA.id}`, { commentaire: "ok" });
      expect(r.statut).toBe(200);
      expect(r.corps).toMatchObject({ id: s.joueurA.id, commentaire: "ok" });
      visible(r.corps);
    });

    it("PATCH d'un joueur sans equipe : accepte, reponse masquee pour un educateur limite a une equipe", async () => {
      const s = await scene();
      const sans = await t.f.joueur({ nom: "GENERE-C", prenom: "Chris", clubId: m.ol.id } as any);
      await t.ds.getRepository(Joueur).update(sans.id, remplis as any);
      const r = await t.appel(s.educA)("PATCH", `/joueurs/${sans.id}`, { commentaire: "ok" });
      expect(r.statut).toBe(200);
      masque(r.corps);
    });

    it("PATCH par l'administrateur : accepte sur un joueur de l'equipe B, champs visibles", async () => {
      const s = await scene();
      const r = await t.appel(s.admin)("PATCH", `/joueurs/${s.joueurB.id}`, { commentaire: "admin" });
      expect(r.statut).toBe(200);
      visible(r.corps);
    });

    it("POST /joueurs : la reponse porte les cinq champs a null (cle presente) pour un educateur", async () => {
      const s = await scene();
      const r = await t.appel(s.educA)("POST", "/joueurs", { nom: "GENERE-N", clubId: m.ol.id });
      expect(r.statut).toBe(201);
      masque(r.corps);
    });

    it("rattachement et detachement d'un joueur de l'equipe A a l'equipe A : reponses avec champs visibles", async () => {
      const s = await scene();
      const att = await t.appel(s.educA)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${s.joueurA.id}`);
      expect(att.statut).toBe(201);
      visible(att.corps);
      const det = await t.appel(s.educA)("DELETE", `/joueurs/equipe/${m.sen26.id}/attach/${s.joueurA.id}`);
      expect(det.statut).toBe(200);
      // Detache de toute equipe : hors perimetre de l'educateur, la reponse est masquee.
      masque(det.corps);
    });

    it("rattachement d'un joueur de l'equipe B a l'equipe A : 404", async () => {
      const s = await scene();
      expect((await t.appel(s.educA)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${s.joueurB.id}`)).statut).toBe(404);
    });

    it("rattachement par l'administrateur d'un joueur de l'equipe B a l'equipe A : champs visibles", async () => {
      const s = await scene();
      const r = await t.appel(s.admin)("POST", `/joueurs/equipe/${m.sen26.id}/attach/${s.joueurB.id}`);
      expect(r.statut).toBe(201);
      visible(r.corps);
    });

    it("creation dans l'equipe A : la reponse est conforme au perimetre (cles presentes)", async () => {
      const s = await scene();
      const r = await t.appel(s.educA)("POST", `/joueurs/equipe/${m.sen26.id}/create`, { nom: "GENERE-NEW" });
      expect(r.statut).toBe(201);
      for (const c of CLES) expect(r.corps).toHaveProperty(c);
      expect(r.corps.scoreFatigue ?? null).toBeNull(); // joueur neuf : aucune donnee de sante
    });
  });

  describe("fatigueMoy de l'analyse du club", () => {
    async function titulairesFatigues(s: Awaited<ReturnType<typeof scene>>) {
      // Quatre titulaires types de l'equipe A (feuilles de la saison active) avec une fatigue connue.
      const repo = t.ds.getRepository(Joueur);
      for (const [i, nom] of ["FA1", "FA2", "FA3"].entries()) {
        const j = await t.f.joueur({ nom, prenom: "Jo", clubId: m.ol.id, equipesAttachees: [m.sen26.id], scoreFatigue: 40 } as any);
        await repo.update(j.id, { scoreFatigue: 40 });
        await t.f.compo({ matchId: m.m26.id, cote: "dom", nom, prenom: "Jo", numero: i + 2 } as any);
      }
      return s;
    }
    const fatigueMoy = async (c: { jeton: string }, equipeId: string) => {
      const r = await t.appel(c)("GET", `/analyse/club/${m.ol.id}?equipeId=${equipeId}`);
      expect(r.statut).toBe(200);
      return r.corps.fatigueMoy as number | null;
    };

    it("educateur de l'equipe A : valeur pour l'equipe A, equipe B du club non consultable (404)", async () => {
      const s = await titulairesFatigues(await scene());
      expect(await fatigueMoy(s.educA, m.sen26.id)).toBe(40);
      expect((await t.appel(s.educA)("GET", `/analyse/club/${m.ol.id}?equipeId=${m.u20.id}`)).statut).toBe(404);
    });

    it("administrateur : valeur", async () => {
      const s = await titulairesFatigues(await scene());
      expect(await fatigueMoy(s.admin, m.sen26.id)).toBe(40);
    });

    it("educateur sans equipe attribuee : valeur pour l'equipe A", async () => {
      const s = await titulairesFatigues(await scene());
      expect(await fatigueMoy(s.libre, m.sen26.id)).toBe(40);
    });
  });

  it("sans jeton : 401", async () => {
    const s = await scene();
    expect((await t.appel()("GET", `/joueurs/${s.joueurA.id}`)).statut).toBe(401);
  });
});
