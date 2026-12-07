// Defence in depth (#45): the service refuses to write across clubs, whatever the caller.

import { ForbiddenException } from "@nestjs/common";
import { DataSource } from "typeorm";

import { Club } from "@/features/clubs/club.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { StatJoueurEquipe } from "@/features/joueurs/stat-joueur-equipe.entity";
import { creerBaseTest, fabriques } from "@test/support/test-db";
import { JoueursService } from "@/features/joueurs/joueurs.service";

describe("JoueursService : club ownership check", () => {
  let ds: DataSource;
  let svc: JoueursService;
  let f: ReturnType<typeof fabriques>;

  beforeEach(async () => {
    ds = await creerBaseTest();
    svc = new JoueursService(
      ds.getRepository(Joueur),
      ds.getRepository(Composition),
      ds.getRepository(Match),
      ds.getRepository(EvenementMatch),
      ds.getRepository(Equipe),
      ds.getRepository(Saison),
      ds.getRepository(StatJoueurEquipe),
      ds.getRepository(Club),
    );
    f = fabriques(ds);
  });
  afterEach(() => ds.destroy());

  async function deuxClubs() {
    const clubA = await f.club("Club A");
    const clubB = await f.club("Club B");
    const saison = await f.saison("2025-2026", 2025, { actif: true });
    const equipeA = await f.equipe({ clubId: clubA.id, nom: "Seniors A", categorie: "Seniors", saisonId: saison.id });
    const equipeB = await f.equipe({ clubId: clubB.id, nom: "Seniors B", categorie: "Seniors", saisonId: saison.id });
    const joueurA = await f.joueur({ nom: "JOUEURA", prenom: "Ali", clubId: clubA.id, licence: "LICA1" });
    return { clubA, clubB, equipeA, equipeB, joueurA };
  }
  const ligne = (id: string) => ds.getRepository(Joueur).findOneByOrFail({ id });

  describe("attachEquipe", () => {
    it("rejects a player of club A attached to a team of club B with 403 and leaves the row unchanged", async () => {
      const c = await deuxClubs();
      const avant = await ligne(c.joueurA.id);

      await expect(svc.attachEquipe(c.joueurA.id, c.equipeB.id)).rejects.toBeInstanceOf(ForbiddenException);

      expect(await ligne(c.joueurA.id)).toEqual(avant);
      expect((await ligne(c.joueurA.id)).equipesAttachees ?? []).not.toContain(c.equipeB.id);
    });

    it("rejects the reverse pair (player of club B, team of club A) with 403", async () => {
      const c = await deuxClubs();
      const joueurB = await f.joueur({ nom: "JOUEURB", prenom: "Bob", clubId: c.clubB.id, licence: "LICB1" });
      const avant = await ligne(joueurB.id);

      await expect(svc.attachEquipe(joueurB.id, c.equipeA.id)).rejects.toMatchObject({ status: 403 });

      expect(await ligne(joueurB.id)).toEqual(avant);
    });

    it("rejects a cross-club attach even when the player already belongs to a team of his own club", async () => {
      const c = await deuxClubs();
      const j = await f.joueur({ nom: "DEJA", prenom: "Dan", clubId: c.clubA.id, equipesAttachees: [c.equipeA.id], licence: "LICA2" });

      await expect(svc.attachEquipe(j.id, c.equipeB.id)).rejects.toBeInstanceOf(ForbiddenException);

      expect((await ligne(j.id)).equipesAttachees).toEqual([c.equipeA.id]);
    });

    it("still attaches a player to a team of his own club", async () => {
      const c = await deuxClubs();

      await svc.attachEquipe(c.joueurA.id, c.equipeA.id);

      expect((await ligne(c.joueurA.id)).equipesAttachees).toEqual([c.equipeA.id]);
    });

    it("keeps answering 404 for an unknown player or team", async () => {
      const c = await deuxClubs();
      await expect(svc.attachEquipe("inconnu", c.equipeA.id)).rejects.toThrow(/introuvable/);
      await expect(svc.attachEquipe(c.joueurA.id, "inconnue")).rejects.toThrow(/introuvable/);
    });
  });

  describe("definirStatEquipe", () => {
    it("rejects a cross-club player/team pair with 403 and writes nothing", async () => {
      const c = await deuxClubs();
      const avant = await ligne(c.joueurA.id);

      await expect(svc.definirStatEquipe(c.joueurA.id, c.equipeB.id, { buts: 7, passesDecisives: 3 })).rejects.toBeInstanceOf(
        ForbiddenException,
      );

      expect(await ds.getRepository(StatJoueurEquipe).count()).toBe(0);
      expect(await ligne(c.joueurA.id)).toEqual(avant);
    });

    it("rejects the reverse pair with 403 and does not touch an existing manual entry", async () => {
      const c = await deuxClubs();
      await svc.definirStatEquipe(c.joueurA.id, c.equipeA.id, { buts: 2 });
      const avant = await ds.getRepository(StatJoueurEquipe).find();
      const joueurB = await f.joueur({ nom: "JOUEURB", prenom: "Bob", clubId: c.clubB.id, licence: "LICB1" });

      await expect(svc.definirStatEquipe(joueurB.id, c.equipeA.id, { buts: 9 })).rejects.toMatchObject({ status: 403 });
      await expect(svc.definirStatEquipe(c.joueurA.id, c.equipeB.id, { buts: 9 })).rejects.toMatchObject({ status: 403 });

      expect(await ds.getRepository(StatJoueurEquipe).find()).toEqual(avant);
    });

    it("still records a manual entry for a same-club pair", async () => {
      const c = await deuxClubs();

      await svc.definirStatEquipe(c.joueurA.id, c.equipeA.id, { buts: 4 });

      expect((await svc.effectif(c.equipeA.id)).find((r) => r.id === c.joueurA.id)).toBeUndefined();
      expect(await ds.getRepository(StatJoueurEquipe).count()).toBe(1);
    });

    it("keeps answering 404 for an unknown player or team", async () => {
      const c = await deuxClubs();
      await expect(svc.definirStatEquipe("inconnu", c.equipeA.id, { buts: 1 })).rejects.toThrow(/introuvable/);
      await expect(svc.definirStatEquipe(c.joueurA.id, "inconnue", { buts: 1 })).rejects.toThrow(/introuvable/);
    });
  });

  describe("admin option", () => {
    it("lets an admin attach across clubs", async () => {
      const c = await deuxClubs();
      await svc.attachEquipe(c.joueurA.id, c.equipeB.id, { admin: true });
      expect((await ligne(c.joueurA.id)).equipesAttachees).toEqual([c.equipeB.id]);
    });

    it("lets an admin set a cross-club manual stat", async () => {
      const c = await deuxClubs();
      await svc.definirStatEquipe(c.joueurA.id, c.equipeB.id, { buts: 3 }, { admin: true });
      expect(await ds.getRepository(StatJoueurEquipe).count()).toBe(1);
    });

    it("stays strict when admin is false or absent", async () => {
      const c = await deuxClubs();
      await expect(svc.attachEquipe(c.joueurA.id, c.equipeB.id, { admin: false })).rejects.toMatchObject({ status: 403 });
      await expect(svc.attachEquipe(c.joueurA.id, c.equipeB.id, {})).rejects.toMatchObject({ status: 403 });
      await expect(svc.definirStatEquipe(c.joueurA.id, c.equipeB.id, { buts: 1 }, { admin: false })).rejects.toMatchObject({ status: 403 });
      await expect(svc.definirStatEquipe(c.joueurA.id, c.equipeB.id, { buts: 1 }, {})).rejects.toMatchObject({ status: 403 });
      expect(await ds.getRepository(StatJoueurEquipe).count()).toBe(0);
      expect((await ligne(c.joueurA.id)).equipesAttachees ?? []).toEqual([]);
    });

    it("rejects a player without club without the admin flag", async () => {
      const c = await deuxClubs();
      const orphelin = await f.joueur({ nom: "ORPHELIN", prenom: "Ole", licence: "LICN1" } as any);
      await ds.getRepository(Joueur).update(orphelin.id, { clubId: null as any });
      await expect(svc.attachEquipe(orphelin.id, c.equipeA.id)).rejects.toMatchObject({ status: 403 });
      await expect(svc.definirStatEquipe(orphelin.id, c.equipeA.id, { buts: 1 })).rejects.toMatchObject({ status: 403 });
      expect(await ds.getRepository(StatJoueurEquipe).count()).toBe(0);
    });
  });
});
