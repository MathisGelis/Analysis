import { DataSource } from "typeorm";

import { Club } from "@/features/clubs/club.entity";

import { Equipe } from "@/features/equipes/equipe.entity";

import { Joueur } from "@/features/joueurs/joueur.entity";
import { LigneClassement } from "@/features/classement/ligne-classement.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { StaffMatch } from "@/features/coachs/staff-match.entity";
import { creerBaseTest, fabriques } from "@test/support/test-db";
import { AnalyseService } from "@/features/analyse/analyse.service";

describe("AnalyseService.rapportClub", () => {
  let ds: DataSource;
  let svc: AnalyseService;
  let f: ReturnType<typeof fabriques>;

  beforeEach(async () => {
    ds = await creerBaseTest();
    svc = new AnalyseService(
      ds.getRepository(Club),
      ds.getRepository(Match),
      ds.getRepository(Joueur),
      ds.getRepository(StaffMatch),
      ds.getRepository(Equipe),
      ds.getRepository(LigneClassement),
      ds.getRepository(Saison),
    );
    f = fabriques(ds);
  });
  afterEach(() => ds.destroy());

  /** Mon club : Seniors (2 matchs en 25-26, 1 en 26-27) + U20 (1 match en 25-26). */
  async function contexte() {
    const moi = await f.club("OL Sud");
    const adv = await f.club("Adverse");
    const s25 = await f.saison("2025-2026", 2025);
    const s26 = await f.saison("2026-2027", 2026);
    const seniors25 = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: s25.id });
    const u20 = await f.equipe({ clubId: moi.id, nom: "U20", categorie: "U20", saisonId: s25.id });
    const seniors26 = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: s26.id });
    const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", categorie: "Seniors", saisonId: s25.id });
    await f.joueur({ nom: "SENIOR", prenom: "Ali", clubId: moi.id });
    await f.joueur({ nom: "JUNIOR", prenom: "Bob", clubId: moi.id });
    const jouer = async (eq: { id: string }, saisonId: string, nom: string, prenom: string, sd = 2, se = 0) => {
      const m = await f.match({
        clubDom: moi.id,
        clubExt: adv.id,
        equipeDomId: eq.id,
        equipeExtId: advEq.id,
        saisonId,
        scoreDom: sd,
        scoreExt: se,
      });
      await f.compo({ matchId: m.id, cote: "dom", nom, prenom });
      return m;
    };
    await jouer(seniors25, s25.id, "SENIOR", "Ali");
    await jouer(seniors25, s25.id, "SENIOR", "Ali");
    await jouer(u20, s25.id, "JUNIOR", "Bob");
    await jouer(seniors26, s26.id, "SENIOR", "Ali");
    return { moi, s25, s26, seniors25, u20, seniors26 };
  }

  it("sans perimetre : tous les matchs du club (comportement historique)", async () => {
    const c = await contexte();
    expect((await svc.rapportClub(c.moi.id)).matchsAnalyses).toBe(4);
  });

  it("par equipe : seuls les matchs de cette equipe, donc de sa saison", async () => {
    const c = await contexte();
    expect((await svc.rapportClub(c.moi.id, { equipeId: c.seniors25.id })).matchsAnalyses).toBe(2);
    expect((await svc.rapportClub(c.moi.id, { equipeId: c.u20.id })).matchsAnalyses).toBe(1);
    expect((await svc.rapportClub(c.moi.id, { equipeId: c.seniors26.id })).matchsAnalyses).toBe(1);
  });

  it("par saison : toutes les equipes du club sur cette saison", async () => {
    const c = await contexte();
    expect((await svc.rapportClub(c.moi.id, { saisonId: c.s25.id })).matchsAnalyses).toBe(3);
    expect((await svc.rapportClub(c.moi.id, { saisonId: c.s26.id })).matchsAnalyses).toBe(1);
  });

  it("les joueurs absents du perimetre ne figurent pas dans le tableau d'impact", async () => {
    const c = await contexte();
    const r = await svc.rapportClub(c.moi.id, { equipeId: c.seniors25.id }, { donneesPrivees: true, equipesGerees: null });
    expect(r.impacts.map((i) => i.nom)).toEqual(["SENIOR"]);
  });

  it.each([
    ["la plus recente d'abord", true],
    ["la plus ancienne d'abord", false],
  ])(
    "sans perimetre : equipe de reference = la plus frequente, et a egalite la plus recente (feuilles importees %s)",
    async (_ordre, recentEnPremier) => {
      const moi = await f.club("OL Sud");
      const adv = await f.club("Adverse");
      const s = await f.saison("2025-2026", 2025);
      const seniors = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: s.id });
      const u20 = await f.equipe({ clubId: moi.id, nom: "U20", categorie: "U20", saisonId: s.id });
      const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", categorie: "Seniors", saisonId: s.id });
      const jouer = (eq: { id: string }, date: string) =>
        f.match({
          clubDom: moi.id,
          clubExt: adv.id,
          equipeDomId: eq.id,
          equipeExtId: advEq.id,
          saisonId: s.id,
          date,
          scoreDom: 1,
          scoreExt: 0,
        });
      if (recentEnPremier) {
        await jouer(seniors, "20/10/2025");
        await jouer(u20, "10/09/2025");
      } else {
        await jouer(u20, "10/09/2025");
        await jouer(seniors, "20/10/2025");
      }

      const r = await svc.rapportClub(moi.id);

      expect(r.perimetre.equipeId).toBe(seniors.id);
    },
  );

  it("impacts a egalite : ordre alphabetique, pas l'ordre de lecture de la base", async () => {
    const moi = await f.club("OL Sud");
    const adv = await f.club("Adverse");
    const s = await f.saison("2025-2026", 2025);
    const eq = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: s.id });
    const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", categorie: "Seniors", saisonId: s.id });
    await f.joueur({ nom: "ZED", prenom: "Zoe", clubId: moi.id });
    await f.joueur({ nom: "ABEL", prenom: "Ali", clubId: moi.id });
    const m = await f.match({
      clubDom: moi.id,
      clubExt: adv.id,
      equipeDomId: eq.id,
      equipeExtId: advEq.id,
      saisonId: s.id,
      scoreDom: 1,
      scoreExt: 0,
    });
    await f.compo({ matchId: m.id, cote: "dom", nom: "ZED", prenom: "Zoe" });
    await f.compo({ matchId: m.id, cote: "dom", nom: "ABEL", prenom: "Ali" });

    const r = await svc.rapportClub(moi.id, { equipeId: eq.id }, { donneesPrivees: true, equipesGerees: null });

    expect(r.impacts.map((i) => i.nom)).toEqual(["ABEL", "ZED"]);
  });

  it("les joueurs associes a moins de points (jugement negatif nomme) ne sont montres qu'au club du joueur", async () => {
    const moi = await f.club("OL Sud");
    const adv = await f.club("Adverse");
    const s = await f.saison("2025-2026", 2025);
    const eq = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: s.id });
    const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", categorie: "Seniors", saisonId: s.id });
    await f.joueur({ nom: "MALCHANCE", prenom: "Ali", clubId: moi.id });
    for (const [i, [sd, se, avec]] of (
      [
        [0, 2, true],
        [0, 1, true],
        [3, 0, false],
      ] as const
    ).entries()) {
      const m = await f.match({
        clubDom: moi.id,
        clubExt: adv.id,
        equipeDomId: eq.id,
        equipeExtId: advEq.id,
        saisonId: s.id,
        scoreDom: sd,
        scoreExt: se,
        date: `2025-10-0${i + 1}`,
      });
      await f.compo({ matchId: m.id, cote: "dom", nom: avec ? "MALCHANCE" : "AUTRE", prenom: avec ? "Ali" : "Bob" });
    }

    const club = await svc.rapportClub(moi.id, { equipeId: eq.id }, { donneesPrivees: true, equipesGerees: null });
    const adversaire = await svc.rapportClub(moi.id, { equipeId: eq.id }, { donneesPrivees: false });

    expect(club.impactsFaibles.map((i) => i.nom)).toEqual(["MALCHANCE"]);
    expect(adversaire.impactsFaibles).toEqual([]);
    expect(adversaire.impacts.every((i) => i.impactPondere > 0)).toBe(true);
    expect(JSON.stringify(adversaire.impacts)).not.toContain("MALCHANCE");
    expect(club.impacts.some((i) => i.impactPondere < 0)).toBe(true);
    expect(JSON.stringify(adversaire.impactsFaibles)).not.toContain("MALCHANCE");
  });

  it("compo probable : un joueur par numero de maillot (postes 1 a 11), lu sur les feuilles recentes", async () => {
    const moi = await f.club("OL Sud");
    const adv = await f.club("Adverse");
    const s = await f.saison("2025-2026", 2025);
    const eq = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: s.id });
    const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", categorie: "Seniors", saisonId: s.id });
    for (const date of ["07/09/2025", "14/09/2025", "21/09/2025"]) {
      const m = await f.match({
        clubDom: moi.id,
        clubExt: adv.id,
        equipeDomId: eq.id,
        equipeExtId: advEq.id,
        saisonId: s.id,
        date,
        scoreDom: 1,
        scoreExt: 0,
      });
      for (let numero = 1; numero <= 11; numero++) {
        await f.compo({ matchId: m.id, cote: "dom", nom: `JOUEUR${numero}`, prenom: "Jo", numero });
      }
    }

    const r = await svc.rapportClub(moi.id, { equipeId: eq.id });

    expect(r.compoProbableSur).toBe(3);
    expect(r.compoProbable.map((c) => [c.numero, c.poste, c.nom, c.matchsJoues])).toEqual([
      [1, "GB", "Jo JOUEUR1", 3],
      [2, "DD", "Jo JOUEUR2", 3],
      [3, "DG", "Jo JOUEUR3", 3],
      [4, "DCD", "Jo JOUEUR4", 3],
      [5, "DCG", "Jo JOUEUR5", 3],
      [6, "MDC", "Jo JOUEUR6", 3],
      [7, "AG", "Jo JOUEUR7", 3],
      [8, "MC", "Jo JOUEUR8", 3],
      [9, "BU", "Jo JOUEUR9", 3],
      [10, "MO", "Jo JOUEUR10", 3],
      [11, "AD", "Jo JOUEUR11", 3],
    ]);
    expect(r.numeros.fiabilite).toMatchObject({ exploitable: true, part: 1 });
    expect(r.numeros.systeme).toBeNull(); // aucun changement de numero : pas de systeme
  });

  it("compo probable : un joueur expulse au DERNIER match est suspendu, donc absent (et signale) ; un rouge plus ancien ne compte plus", async () => {
    const moi = await f.club("OL Sud");
    const adv = await f.club("Adverse");
    const s = await f.saison("2025-2026", 2025);
    const eq = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: s.id });
    const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", categorie: "Seniors", saisonId: s.id });
    const dates = ["07/09/2025", "14/09/2025", "21/09/2025"];
    const matchs: { id: string }[] = [];
    for (const date of dates) {
      const m = await f.match({
        clubDom: moi.id,
        clubExt: adv.id,
        equipeDomId: eq.id,
        equipeExtId: advEq.id,
        saisonId: s.id,
        date,
        scoreDom: 1,
        scoreExt: 0,
      });
      for (let numero = 1; numero <= 12; numero++) {
        await f.compo({ matchId: m.id, cote: "dom", nom: `JOUEUR${numero}`, prenom: "Jo", numero, titulaire: numero <= 11 });
      }
      matchs.push(m);
    }
    // Un rouge ancien (premier match) : purge depuis. Un second jaune (double_jaune) au dernier match : suspendu.
    await f.evenement({ matchId: matchs[0].id, type: "carton", sousType: "rouge", equipe: "dom", joueur: "JOUEUR3 Jo", minute: 50 });
    await f.evenement({ matchId: matchs[2].id, type: "carton", sousType: "double_jaune", equipe: "dom", joueur: "JOUEUR9 Jo", minute: 70 });

    const r = await svc.rapportClub(moi.id, { equipeId: eq.id });

    expect(r.suspendus).toEqual(["Jo JOUEUR9"]);
    const noms = r.compoProbable.map((c) => c.nom);
    expect(noms).not.toContain("Jo JOUEUR9");
    expect(noms).toContain("Jo JOUEUR3");
    expect(r.compoProbable.find((c) => c.numero === 9)?.nom).not.toBe("Jo JOUEUR9");
  });

  it("equipe sans match : rapport vide, sans planter", async () => {
    const c = await contexte();
    const vide = await f.equipe({ clubId: c.moi.id, nom: "Seniors 2", categorie: "Seniors", saisonId: c.s26.id });
    const r = await svc.rapportClub(c.moi.id, { equipeId: vide.id });
    expect(r.matchsAnalyses).toBe(0);
    expect(r.impacts).toEqual([]);
  });

  it("club inconnu : 404", async () => {
    await expect(svc.rapportClub("inconnu")).rejects.toThrow(/introuvable/);
  });

  describe("tendances", () => {
    /** 10 matchs de ma poule : 5 defaites puis 5 victoires ; dates jj/mm/aaaa a cheval sur deux annees. */
    async function saisonEnDeuxTemps(actif: boolean, suffixe = "") {
      const moi = await f.club(`OL Sud${suffixe}`);
      const saison = await f.saison(suffixe ? "2024-2025" : "2025-2026", suffixe ? 2024 : 2025, { actif });
      const poule = { categorie: "Seniors", division: "D2", competitionLibelle: "Seniors D2", poule: "C", saisonId: saison.id };
      const eq = await f.equipe({ clubId: moi.id, nom: "Seniors D2 Poule C", ...poule });
      const advs: { club: Club; equipe: Equipe }[] = [];
      for (let i = 0; i < 12; i++) {
        const club = await f.club(`Adv ${i + 1}${suffixe}`);
        const equipe = await f.equipe({ clubId: club.id, nom: `Adv ${i + 1}`, ...poule });
        advs.push({ club, equipe });
        await ds.getRepository(LigneClassement).save({
          clubId: club.id,
          equipeId: equipe.id,
          saisonId: saison.id,
          rang: i + 1,
          joues: 10,
          v: 0,
          n: 0,
          d: 0,
          bp: 0,
          bc: 0,
          pts: 30 - i,
        } as any);
      }
      // Ordre d'insertion volontairement melange : la chronologie doit venir des dates.
      const dates = [
        "27/09/2025",
        "04/10/2025",
        "18/10/2025",
        "15/11/2025",
        "06/12/2025",
        "10/01/2026",
        "24/01/2026",
        "07/02/2026",
        "21/02/2026",
        "15/03/2026",
      ];
      const scores: [number, number][] = [
        [0, 1],
        [0, 2],
        [0, 1],
        [1, 2],
        [0, 1],
        [3, 0],
        [2, 0],
        [3, 0],
        [2, 1],
        [3, 0],
      ];
      const ordre = [9, 0, 5, 3, 7, 1, 8, 2, 6, 4];
      const matchs: Match[] = [];
      for (const i of ordre) {
        // Les 5 premiers contre le haut du classement, les 5 derniers contre le bas.
        const adv = advs[i < 5 ? i : 11 - (i - 5)];
        matchs.push(
          await f.match({
            clubDom: moi.id,
            clubExt: adv.club.id,
            equipeDomId: eq.id,
            equipeExtId: adv.equipe.id,
            saisonId: saison.id,
            date: dates[i],
            journee: String(i + 1),
            scoreDom: scores[i][0],
            scoreExt: scores[i][1],
            statut: "joue",
          }),
        );
      }
      return { moi, saison, eq, advs, matchs };
    }

    it("dynamique en hausse detectee sur des dates jj/mm/aaaa desordonnees", async () => {
      const c = await saisonEnDeuxTemps(true);
      const r = await svc.rapportClub(c.moi.id, { equipeId: c.eq.id });
      const t = r.tendances;
      expect(t.matchs).toBe(10);
      expect(t.courbe.map((p) => p.issue).join("")).toBe("DDDDDVVVVV");
      expect(t.forme).toMatchObject({ sens: "hausse", fenetre: 5 });
      expect(t.forme.recente.pts).toBe(15);
      expect(t.insights.map((i) => i.id)).toEqual(expect.arrayContaining(["forme-hausse", "serie-victoires"]));
    });

    it("perimetre : equipe, saison, poule ; fatigue des joueurs seulement sur la saison active", async () => {
      const actif = await saisonEnDeuxTemps(true);
      // Trois titulaires types avec une fatigue connue (30, 50, 70) et un quatrieme sans donnee (ignore).
      // Un numero par joueur (2 a 5) : la compo probable se lit dans les numeros de maillot.
      for (const [i, [nom, fatigue]] of (
        [
          ["ALPHA", 30],
          ["BRAVO", 50],
          ["CHARLIE", 70],
          ["DELTA", null],
        ] as const
      ).entries()) {
        await f.joueur({ nom, prenom: "Jo", clubId: actif.moi.id, ...(fatigue === null ? {} : { scoreFatigue: fatigue }) });
        for (const m of actif.matchs.slice(0, 4)) await f.compo({ matchId: m.id, cote: "dom", nom, prenom: "Jo", numero: i + 2 });
      }
      const r1 = await svc.rapportClub(actif.moi.id, { equipeId: actif.eq.id }, { donneesPrivees: true, equipesGerees: null });
      expect(r1.perimetre).toMatchObject({ equipeNom: "Seniors D2 Poule C", saisonNom: "2025-2026", saisonActive: true, poule: "C" });
      expect(r1.fatigueMoy).toBe(50); // moyenne de 30, 50, 70 : DELTA n'a aucune donnee, il ne compte pas
      // Rapport demande par un autre club : la fatigue (donnee privee du club analyse) n'y entre pas.
      expect((await svc.rapportClub(actif.moi.id, { equipeId: actif.eq.id })).fatigueMoy).toBeNull();

      const archive = await saisonEnDeuxTemps(false, " archive");
      const r2 = await svc.rapportClub(archive.moi.id, { equipeId: archive.eq.id }, { donneesPrivees: true, equipesGerees: null });
      expect(r2.perimetre.saisonActive).toBe(false);
      expect(r2.fatigueMoy).toBeNull();
    });

    it("fatigue moyenne : null sans aucune donnee, jamais un 50 invente", async () => {
      const actif = await saisonEnDeuxTemps(true);
      expect(
        (await svc.rapportClub(actif.moi.id, { equipeId: actif.eq.id }, { donneesPrivees: true, equipesGerees: null })).fatigueMoy,
      ).toBeNull();
    });

    it("fatigue moyenne : seulement pour une equipe geree (ensemble), toujours pour l'administrateur (null), jamais si omis", async () => {
      const actif = await saisonEnDeuxTemps(true);
      for (const [i, nom] of ["ALPHA", "BRAVO", "CHARLIE"].entries()) {
        await f.joueur({ nom, prenom: "Jo", clubId: actif.moi.id, scoreFatigue: 40 + i * 10 });
        for (const m of actif.matchs.slice(0, 4)) await f.compo({ matchId: m.id, cote: "dom", nom, prenom: "Jo", numero: i + 2 });
      }
      const portee = { equipeId: actif.eq.id };
      const moy = async (equipesGerees?: ReadonlySet<string> | null) =>
        (await svc.rapportClub(actif.moi.id, portee, { donneesPrivees: true, ...(equipesGerees === undefined ? {} : { equipesGerees }) }))
          .fatigueMoy;
      expect(await moy(new Set([actif.eq.id]))).toBe(50);
      expect(await moy(null)).toBe(50);
      expect(await moy(new Set(["autre-equipe"]))).toBeNull();
      expect(await moy(new Set())).toBeNull();
      expect(await moy()).toBeNull();
    });

    describe("fatigueMoy sans equipeId : perimetre des equipes gerees", () => {
      /** Saison active, equipes A et B du club, titulaires types a fatigue 40 presents sur toutes les feuilles. */
      async function equipesAB(matchsA: number, matchsB: number, extra: { sansEquipe?: boolean } = {}) {
        const moi = await f.club("OL Sud");
        const adv = await f.club("Adverse");
        const s = await f.saison("2025-2026", 2025, { actif: true });
        const poule = { categorie: "Seniors", division: "D2", competitionLibelle: "Seniors D2", poule: "C", saisonId: s.id };
        const a = await f.equipe({ clubId: moi.id, nom: "Equipe A", ...poule });
        const b = await f.equipe({ clubId: moi.id, nom: "Equipe B", ...poule });
        const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", ...poule });
        let jour = 1;
        const jouer = async (equipeDomId: string | undefined) => {
          const m = await f.match({
            clubDom: moi.id,
            clubExt: adv.id,
            ...(equipeDomId ? { equipeDomId } : {}),
            equipeExtId: advEq.id,
            saisonId: s.id,
            date: `${String(jour++).padStart(2, "0")}/10/2025`,
            scoreDom: 1,
            scoreExt: 0,
          });
          for (const [i, nom] of ["ALPHA", "BRAVO", "CHARLIE"].entries()) {
            await f.compo({ matchId: m.id, cote: "dom", nom, prenom: "Jo", numero: i + 2 });
          }
        };
        for (const [i, nom] of ["ALPHA", "BRAVO", "CHARLIE"].entries()) {
          await f.joueur({ nom, prenom: "Jo", clubId: moi.id, scoreFatigue: 40 + i * 10 });
        }
        for (let k = 0; k < matchsA; k++) await jouer(a.id);
        for (let k = 0; k < matchsB; k++) await jouer(b.id);
        if (extra.sansEquipe) await jouer(undefined);
        return { moi, a, b };
      }
      const moy = async (c: { moi: { id: string } }, portee: { equipeId?: string }, gerees?: ReadonlySet<string> | null) =>
        (await svc.rapportClub(c.moi.id, portee, { donneesPrivees: true, ...(gerees === undefined ? {} : { equipesGerees: gerees }) }))
          .fatigueMoy;

      it("fuite : l'educateur de la seule equipe B (la plus frequente) ne voit pas la fatigue agregee des equipes A et B", async () => {
        const c = await equipesAB(1, 3);
        expect(await moy(c, {}, new Set([c.b.id]))).toBeNull();
        expect(await moy(c, {}, new Set([c.a.id]))).toBeNull();
      });

      it("il gere chaque equipe presente dans les matchs : la valeur est rendue", async () => {
        const c = await equipesAB(1, 3);
        expect(await moy(c, {}, new Set([c.a.id, c.b.id]))).toBe(50);
      });

      it("matchs d'une seule equipe geree : la valeur est rendue", async () => {
        const c = await equipesAB(0, 3);
        expect(await moy(c, {}, new Set([c.b.id]))).toBe(50);
        expect(await moy(c, {}, new Set([c.a.id]))).toBeNull();
      });

      it("avec equipeId : rendue si l'equipe est geree, null sinon", async () => {
        const c = await equipesAB(1, 3);
        expect(await moy(c, { equipeId: c.b.id }, new Set([c.b.id]))).toBe(50);
        expect(await moy(c, { equipeId: c.b.id }, new Set([c.a.id]))).toBeNull();
      });

      it("administrateur (null) : toujours rendue ; options omises : jamais", async () => {
        const c = await equipesAB(1, 3);
        expect(await moy(c, {}, null)).toBe(50);
        expect(await moy(c, { equipeId: c.a.id }, null)).toBe(50);
        expect(await moy(c, {})).toBeNull();
      });

      it("un match joue sans equipe du club renseignee : null pour un non administrateur, valeur pour l'administrateur", async () => {
        const c = await equipesAB(1, 3, { sansEquipe: true });
        expect(await moy(c, {}, new Set([c.a.id, c.b.id]))).toBeNull();
        expect(await moy(c, {}, null)).toBe(50);
      });
    });

    it("niveau des adversaires : rang au classement de la poule", async () => {
      const c = await saisonEnDeuxTemps(true);
      const t = (await svc.rapportClub(c.moi.id, { equipeId: c.eq.id })).tendances;
      // 12 equipes classees : tiers de 4. 5 matchs contre les rangs 1-5 (haut : 4, milieu : 1), 5 contre 12-8 (bas : 4, milieu : 1).
      expect(t.parNiveau).not.toBeNull();
      const haut = t.parNiveau!.find((n) => n.niveau === "haut")!;
      const bas = t.parNiveau!.find((n) => n.niveau === "bas")!;
      expect(haut.bilan).toMatchObject({ joues: 4, pts: 0 });
      expect(bas.bilan).toMatchObject({ joues: 4, pts: 12 });
      expect(t.insights.map((i) => i.id)).toContain("niveau-haut-faible");
    });

    it("cartons et minutes lus dans les evenements du club, pas de l'adversaire", async () => {
      const c = await saisonEnDeuxTemps(true);
      const m = c.matchs[0];
      await f.evenement({ matchId: m.id, type: "carton", sousType: "jaune", equipe: "dom", joueur: "AMI Paul", minute: 80 });
      await f.evenement({ matchId: m.id, type: "carton", sousType: "rouge", equipe: "dom", joueur: "AMI Bob", minute: 85 });
      await f.evenement({ matchId: m.id, type: "carton", sousType: "jaune", equipe: "ext", joueur: "ADV Zed", minute: 10 });
      const t = (await svc.rapportClub(c.moi.id, { equipeId: c.eq.id })).tendances;
      expect(t.discipline).toMatchObject({ jaunes: 1, rouges: 1, cartonsAvecMinute: 2 });
      expect(t.discipline.parTranche[5]).toBe(2);
    });
  });

  describe("faiblesses", () => {
    it("les numeros sans titulaire fixe sont regroupes en une seule ligne, apres les alertes", async () => {
      const moi = await f.club("OL Sud");
      const adv = await f.club("Adverse");
      const saison = await f.saison("2025-2026", 2025, { actif: true });
      const eq = await f.equipe({ clubId: moi.id, nom: "Seniors", categorie: "Seniors", saisonId: saison.id });
      const advEq = await f.equipe({ clubId: adv.id, nom: "Adverse", categorie: "Seniors", saisonId: saison.id });
      // 8 matchs, 3 dossards (2, 3, 4) portes chaque fois par un joueur different.
      for (let i = 0; i < 8; i++) {
        const m = await f.match({
          clubDom: moi.id,
          clubExt: adv.id,
          equipeDomId: eq.id,
          equipeExtId: advEq.id,
          saisonId: saison.id,
          scoreDom: 1,
          scoreExt: 1,
        });
        for (const numero of [2, 3, 4]) await f.compo({ matchId: m.id, cote: "dom", nom: `J${numero}-${i}`, numero });
      }
      const { faiblesses } = await svc.rapportClub(moi.id, { equipeId: eq.id });
      const dossards = faiblesses.filter((x) => x.titre.includes("sans titulaire fixe") || x.titre.includes("pas de titulaire fixe"));
      expect(dossards).toHaveLength(1);
      expect(dossards[0].titre).toBe("3 numeros sans titulaire fixe");
      expect(dossards[0].detail).toContain("2 (8 joueurs)");
      // Les niveaux les plus graves d'abord.
      const rang = { critique: 0, alerte: 1, info: 2 };
      expect(faiblesses.map((x) => rang[x.niveau])).toEqual([...faiblesses.map((x) => rang[x.niveau])].sort());
    });
  });

  describe("dynamiquePoule", () => {
    it("une ligne par equipe de la poule : classement, forme recente, sens, serie", async () => {
      const moi = await f.club("OL Sud");
      const saison = await f.saison("2025-2026", 2025, { actif: true });
      const poule = { categorie: "Seniors", division: "D2", competitionLibelle: "Seniors D2", poule: "C", saisonId: saison.id };
      const a = await f.equipe({ clubId: moi.id, nom: "Seniors D2 Poule C", ...poule });
      const clubB = await f.club("Bravo");
      const b = await f.equipe({ clubId: clubB.id, nom: "Seniors D2 Poule C", ...poule });
      const autrePoule = await f.equipe({ clubId: clubB.id, nom: "Bravo B", ...poule, poule: "A" });
      await ds.getRepository(LigneClassement).save([
        { clubId: moi.id, equipeId: a.id, saisonId: saison.id, rang: 2, joues: 8, v: 4, n: 0, d: 4, bp: 9, bc: 8, pts: 12 },
        { clubId: clubB.id, equipeId: b.id, saisonId: saison.id, rang: 1, joues: 8, v: 6, n: 0, d: 2, bp: 12, bc: 5, pts: 18 },
      ] as any);
      // A : 4 victoires puis 4 defaites (en baisse) ; B : l'inverse ne se joue pas, il gagne toujours.
      const scoresA = [
        [1, 0],
        [1, 0],
        [1, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [0, 1],
        [0, 1],
      ];
      for (let i = 0; i < 8; i++) {
        await f.match({
          clubDom: moi.id,
          clubExt: clubB.id,
          equipeDomId: a.id,
          equipeExtId: b.id,
          saisonId: saison.id,
          date: `0${i + 1}/10/2025`,
          journee: String(i + 1),
          scoreDom: scoresA[i][0],
          scoreExt: scoresA[i][1],
          statut: "joue",
        });
      }

      const r = await svc.dynamiquePoule(a.id);

      expect(r.equipes.map((e) => e.nom)).toEqual(["Bravo", "OL Sud"]); // par rang, sous le nom du club (pas celui de l'equipe)
      expect(r.equipes.find((e) => e.equipeId === autrePoule.id)).toBeUndefined(); // autre poule exclue
      const ol = r.equipes.find((e) => e.nom === "OL Sud")!;
      expect(ol).toMatchObject({ rang: 2, joues: 8, sens: "baisse" });
      expect(ol.formeRecente).toEqual(["V", "D", "D", "D", "D"]);
      expect(ol.serie).toEqual({ type: "defaites", longueur: 4 });
      expect(r.equipes.find((e) => e.nom === "Bravo")).toMatchObject({ sens: "hausse" });
    });

    it("equipe inconnue : 404", async () => {
      await expect(svc.dynamiquePoule("inconnue")).rejects.toThrow(/introuvable/);
    });
  });
});
