import { randomBytes } from "node:crypto";
import { DataSource } from "typeorm";

import { OPTIONS_ENTITES } from "@/database/entities";
import { MIGRATIONS } from "@/database/postgres";
import { SanteSansTexteLibre1797600000000 } from "@/database/migrations/1797600000000-SanteSansTexteLibre";
import { refuserBaseHebergee } from "@test/support/test-db";

// Ces tests exigent un Postgres (TEST_DATABASE_URL) ; sans lui, ils sont ignores.
const URL_PG = process.env.TEST_DATABASE_URL;
const sur = URL_PG ? describe : describe.skip;

sur("migrations Postgres", () => {
  let schema: string;
  let ds: DataSource;

  /** Le schema est choisi par le search_path de la connexion : les migrations ecrivent des noms non qualifies. */
  async function connecter() {
    return new DataSource({
      type: "postgres",
      url: URL_PG!,
      ...OPTIONS_ENTITES,
      synchronize: false,
      migrations: MIGRATIONS,
      extra: { max: 2, options: `-c search_path=${schema}` },
    }).initialize();
  }

  beforeEach(async () => {
    refuserBaseHebergee(URL_PG!);
    schema = `m_${randomBytes(6).toString("hex")}`;
    const admin = await new DataSource({ type: "postgres", url: URL_PG!, extra: { max: 1 } }).initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    // Simule Supabase : roles publics et privileges par defaut accordes a toute table creee.
    await admin.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    END $$`);
    await admin.query(`GRANT USAGE ON SCHEMA "${schema}" TO anon, authenticated`);
    await admin.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA "${schema}" GRANT ALL ON TABLES TO anon, authenticated`);
    await admin.destroy();
    ds = await connecter();
  });

  afterEach(async () => {
    await ds.destroy();
    const admin = await new DataSource({ type: "postgres", url: URL_PG!, extra: { max: 1 } }).initialize();
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.destroy();
  });

  it("le schema migre est exactement celui des entites : aucune derive a rattraper", async () => {
    await ds.runMigrations();

    const { upQueries } = await ds.driver.createSchemaBuilder().log();

    expect(upQueries.map((q) => q.query)).toEqual([]);
  });

  it("ClubConcerneDirect : chaque evenement deja saisi recoit le club de son cote", async () => {
    await ds.runMigrations();
    await ds.undoLastMigration(); // PosteSaisi (posee apres)
    await ds.undoLastMigration(); // LienActivationCompte (posee apres)
    await ds.undoLastMigration();
    await ds.query(`INSERT INTO "clubs" ("id", "nom") VALUES ('cc1', 'Club Un'), ('cc2', 'Club Deux')`);
    await ds.query(`INSERT INTO "matchs" ("id", "club_dom", "club_ext") VALUES ('mcc', 'cc1', 'cc2')`);
    for (const [id, match, cote] of [
      ["ecc1", "mcc", "dom"],
      ["ecc2", "mcc", "ext"],
      ["ecc3", "disparu", "dom"],
    ])
      await ds.query(
        `INSERT INTO "evenements_direct" ("id", "match_id", "cote", "type", "periode", "minute", "contextes") VALUES ($1, $2, $3, 'blessure', 1, 3, '[]')`,
        [id, match, cote],
      );
    await ds.runMigrations();
    const lignes: { id: string; clubConcerne: string | null }[] = await ds.query(
      `SELECT "id", "clubConcerne" FROM "evenements_direct" ORDER BY "id"`,
    );
    expect(Object.fromEntries(lignes.map((l) => [l.id, l.clubConcerne]))).toEqual({ ecc1: "cc1", ecc2: "cc2", ecc3: null });
    await ds.query(`DELETE FROM "evenements_direct"`);
    await ds.query(`DELETE FROM "matchs" WHERE "id" = 'mcc'`);
    await ds.query(`DELETE FROM "clubs" WHERE "id" IN ('cc1', 'cc2')`);
  });

  it("SanteSansTexteLibre : les valeurs libres d'une blessure reviennent aux listes, le commentaire disparait", async () => {
    await ds.runMigrations();
    await ds.undoLastMigration(); // PosteSaisi (posee apres)
    await ds.undoLastMigration(); // LienActivationCompte (posee apres)
    await ds.undoLastMigration(); // ClubConcerneDirect (posee apres)
    await ds.undoLastMigration(); // CouleursClubs (posee apres)
    await ds.undoLastMigration(); // BlessuresSansGravite (posee apres) : la colonne `gravite` existe de nouveau
    await ds.undoLastMigration(); // EffacementsJoueurs (posee apres)
    await ds.undoLastMigration(); // DemandesDroits (posee apres)
    await ds.undoLastMigration(); // revient avant SanteSansTexteLibre : la colonne `details` existe de nouveau
    const ajouter = (id: string, loc: string | null, gravite: string | null, statut: string | null, details: string | null) =>
      ds.query(
        `INSERT INTO "blessures" ("id", "joueur_id", "localisation", "gravite", "statut", "details") VALUES ($1, 'j1', $2, $3, $4, $5)`,
        [id, loc, gravite, statut, details],
      );
    await ajouter("b1", "Ligament croise gauche", "moderee", "Reprise course", "rupture, IRM prevue");
    await ajouter("b2", "Menisque droit", "Legere", "Retabli", null);
    await ajouter("b3", "cheville", "Moyenne", "Indisponible", null);
    await ajouter("b4", "Cuisse \u00b7 myoaponevrotique", "tres grave", "n'importe quoi", null);
    await ajouter("b5", "Epaule gauche", "Grave", "Suspendu", null);
    await ajouter("b6", "Genou", null, null, null);

    // On rejoue cette seule migration (la suivante supprime la colonne `gravite` que ce test lit encore).
    const executeur = ds.createQueryRunner();
    await new SanteSansTexteLibre1797600000000().up(executeur);
    await executeur.release();

    const lignes: { id: string; localisation: string | null; gravite: string | null; statut: string | null }[] = await ds.query(
      `SELECT "id", "localisation", "gravite", "statut" FROM "blessures" ORDER BY "id"`,
    );
    const par = Object.fromEntries(lignes.map((l) => [l.id, l]));
    expect(par.b1).toMatchObject({ localisation: "Genou gauche", gravite: "Moyenne", statut: "Reprise" }); // diagnostic -> genou
    expect(par.b2).toMatchObject({ localisation: "Genou droit", gravite: "Legere", statut: "Retabli" });
    expect(par.b3).toMatchObject({ localisation: "Cheville", gravite: "Moyenne", statut: "Indisponible" }); // casse corrigee
    expect(par.b4).toMatchObject({ localisation: null, gravite: null, statut: "Indisponible" }); // texte libre efface
    expect(par.b5).toMatchObject({ localisation: "Epaule gauche", gravite: "Grave", statut: "Suspendu" }); // statut de l'application garde
    expect(par.b6).toMatchObject({ localisation: "Genou", gravite: null, statut: null });
    const colonnes: { column_name: string }[] = await ds.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'blessures'`,
    );
    expect(colonnes.map((c) => c.column_name)).not.toContain("details");
  });

  it("BlessuresSansGravite : la colonne de gravite disparait, la zone, les dates et le statut restent", async () => {
    await ds.runMigrations();
    const colonnes: { column_name: string }[] = await ds.query(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'blessures'`,
    );
    const noms = colonnes.map((c) => c.column_name);
    expect(noms).not.toContain("gravite");
    expect(noms).toEqual(expect.arrayContaining(["localisation", "dateDebut", "retourEstime", "statut"]));
  });

  it("chaque table est verrouillee : RLS active, aucun privilege pour anon ni authenticated", async () => {
    await ds.runMigrations();

    const tables: { relname: string; relrowsecurity: boolean }[] = await ds.query(
      `SELECT c.relname, c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = $1 AND c.relkind = 'r'`,
      [schema],
    );
    expect(tables.length).toBeGreaterThanOrEqual(18);
    expect(tables.filter((t) => !t.relrowsecurity).map((t) => t.relname)).toEqual([]);

    const ouvertes: { relname: string; role: string }[] = await ds.query(
      `SELECT c.relname, r.rolname AS role FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       CROSS JOIN (VALUES ('anon'), ('authenticated')) AS r(rolname)
       WHERE n.nspname = $1 AND c.relkind = 'r'
         AND has_table_privilege(r.rolname, format('%I.%I', n.nspname, c.relname), 'SELECT,INSERT,UPDATE,DELETE')`,
      [schema],
    );
    expect(ouvertes).toEqual([]);
  });

  it("une table creee apres coup n'est pas ouverte a anon (privileges par defaut retires)", async () => {
    await ds.runMigrations();

    await ds.query(`CREATE TABLE futur (id varchar PRIMARY KEY)`);

    const [{ ouvert }] = await ds.query(`SELECT has_table_privilege('anon', $1, 'SELECT') AS ouvert`, [`${schema}.futur`]);
    expect(ouvert).toBe(false);
  });

  it("reversible : annuler toutes les migrations ne laisse que la table de suivi", async () => {
    await ds.runMigrations();
    for (const _ of ds.migrations) await ds.undoLastMigration(); // toutes, quel qu'en soit le nombre

    const restantes: { tablename: string }[] = await ds.query(`SELECT tablename FROM pg_tables WHERE schemaname = $1 ORDER BY 1`, [schema]);

    expect(restantes.map((t) => t.tablename)).toEqual(["migrations"]);
  });

  it("deux executions de suite : la seconde n'a plus rien a faire", async () => {
    await ds.runMigrations();

    expect(await ds.runMigrations()).toEqual([]);
  });
});
