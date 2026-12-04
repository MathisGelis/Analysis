import { randomBytes } from "node:crypto";
import { DataSource } from "typeorm";

import { OPTIONS_ENTITES } from "@/database/entities";
import { MIGRATIONS } from "@/database/postgres";
import { refuserBaseHebergee } from "@test/support/test-db";

// Ces tests exigent un Postgres (TEST_DATABASE_URL) ; sans lui, ils sont ignores.
const URL_PG = process.env.TEST_DATABASE_URL;
const sur = URL_PG ? describe : describe.skip;

/** Date ISO (UTC) situee a `mois` mois et `jours` jours avant maintenant (valeurs negatives : dans le futur). */
function ilYA(mois: number, jours = 0): string {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - mois);
  d.setUTCDate(d.getUTCDate() - jours);
  return d.toISOString();
}

sur("purger_journal_audit : plancher de 12 mois (Postgres)", () => {
  let schema: string;
  let ds: DataSource;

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

  async function inserer(id: string, le: string) {
    await ds.query(`INSERT INTO journal_audit (id, le, action) VALUES ($1, $2, 'test')`, [id, le]);
  }

  async function restants(): Promise<string[]> {
    const lignes: { id: string }[] = await ds.query(`SELECT id FROM journal_audit ORDER BY id`);
    return lignes.map((l) => l.id);
  }

  async function purger(avant: string): Promise<number> {
    const [{ n }] = await ds.query(`SELECT purger_journal_audit($1) AS n`, [avant]);
    return Number(n);
  }

  beforeEach(async () => {
    refuserBaseHebergee(URL_PG!);
    schema = `p_${randomBytes(6).toString("hex")}`;
    const admin = await new DataSource({ type: "postgres", url: URL_PG!, extra: { max: 1 } }).initialize();
    await admin.query(`CREATE SCHEMA "${schema}"`);
    await admin.destroy();
    ds = await connecter();
    await ds.runMigrations();
    await inserer("ancienne", ilYA(13));
    await inserer("recente", ilYA(0, 1));
    await inserer("future", ilYA(0, -30));
  });

  afterEach(async () => {
    await ds.destroy();
    const admin = await new DataSource({ type: "postgres", url: URL_PG!, extra: { max: 1 } }).initialize();
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.destroy();
  });

  it("avec une coupure lointaine dans le futur, seule la ligne de plus de 12 mois est supprimee", async () => {
    const n = await purger("9999-01-01");

    expect(n).toBe(1);
    expect(await restants()).toEqual(["future", "recente"]);
  });

  it("avec une coupure tres ancienne, rien n'est supprime", async () => {
    const n = await purger("2000-01-01");

    expect(n).toBe(0);
    expect(await restants()).toEqual(["ancienne", "future", "recente"]);
  });

  it("avec une coupure normale (13 mois), seules les lignes plus anciennes sont supprimees", async () => {
    await inserer("tres-ancienne", ilYA(20));

    const n = await purger(ilYA(13, 1));

    expect(n).toBe(1);
    expect(await restants()).toEqual(["ancienne", "future", "recente"]);
  });

  it("une coupure a 6 mois ne peut pas entamer la fenetre de 12 mois", async () => {
    await inserer("sept-mois", ilYA(7));
    await inserer("onze-mois", ilYA(11));

    const n = await purger(ilYA(6));

    expect(n).toBe(1);
    expect(await restants()).toEqual(["future", "onze-mois", "recente", "sept-mois"]);
  });

  it("renvoie le nombre exact de lignes supprimees", async () => {
    await inserer("ancienne-2", ilYA(14));
    await inserer("ancienne-3", ilYA(30));

    expect(await purger("9999-01-01")).toBe(3);
    expect(await restants()).toEqual(["future", "recente"]);
  });

  it("une table vide ou sans ligne eligible renvoie 0", async () => {
    await ds.query(`DELETE FROM journal_audit WHERE id = 'ancienne'`);

    expect(await purger("9999-01-01")).toBe(0);
    expect(await restants()).toEqual(["future", "recente"]);
  });
});
