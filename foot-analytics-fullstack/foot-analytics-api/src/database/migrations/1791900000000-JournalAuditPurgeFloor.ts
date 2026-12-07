import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Plancher de la purge du journal d'audit (#44). purger_journal_audit est SECURITY DEFINER et acceptait n'importe
 * quelle date : un bug ou une injection pouvait vider le journal. Le seuil effectif devient le plus petit de `avant` et
 * de now() - 12 mois (ISO 8601 UTC, le format ecrit par l'application, donc comparable en texte) : aucune trace de moins
 * de 12 mois n'est jamais supprimee. CREATE OR REPLACE conserve proprietaire et droits (REVOKE PUBLIC, GRANT foot_app).
 */
export class JournalAuditPurgeFloor1791900000000 implements MigrationInterface {
  name = "JournalAuditPurgeFloor1791900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        EXECUTE format($f$
          CREATE OR REPLACE FUNCTION %1$I.purger_journal_audit(avant character varying) RETURNS integer
          LANGUAGE plpgsql SECURITY DEFINER SET search_path = %1$I AS $corps$
          DECLARE
            n integer;
            plancher character varying := to_char((now() AT TIME ZONE 'UTC') - interval '12 months', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
          BEGIN
            DELETE FROM journal_audit WHERE le < LEAST(avant, plancher);
            GET DIAGNOSTICS n = ROW_COUNT;
            RETURN n;
          END $corps$
        $f$, current_schema());
        EXECUTE format('REVOKE ALL ON FUNCTION %I.purger_journal_audit(character varying) FROM PUBLIC', current_schema());
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        EXECUTE format($f$
          CREATE OR REPLACE FUNCTION %1$I.purger_journal_audit(avant character varying) RETURNS integer
          LANGUAGE plpgsql SECURITY DEFINER SET search_path = %1$I AS $corps$
          DECLARE n integer;
          BEGIN
            DELETE FROM journal_audit WHERE le < avant;
            GET DIAGNOSTICS n = ROW_COUNT;
            RETURN n;
          END $corps$
        $f$, current_schema());
        EXECUTE format('REVOKE ALL ON FUNCTION %I.purger_journal_audit(character varying) FROM PUBLIC', current_schema());
      END $$;
    `);
  }
}
