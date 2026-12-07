import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Fair-play points, counted by hand by a club's staff for the teams of a league: one row per
 * (team the table is for, team counted), private to the club that entered it.
 */
export class PointsFairPlay1792000000000 implements MigrationInterface {
  name = "PointsFairPlay1792000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "points_fair_play" ("id" character varying NOT NULL, "club_id" character varying NOT NULL, "equipe_saisie_id" character varying NOT NULL, "equipe_id" character varying NOT NULL, "s1" integer NOT NULL DEFAULT '0', "s2" integer NOT NULL DEFAULT '0', "s3" integer NOT NULL DEFAULT '0', "s4a7" integer NOT NULL DEFAULT '0', "s8a6m" integer NOT NULL DEFAULT '0', "s6ma2a" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_b27b72a92d3cab7f1d2128ef1c6" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_18e637303117f526c81cd8feec" ON "points_fair_play" ("club_id") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_f2578b3bb773f72fe628b59a59" ON "points_fair_play" ("equipe_saisie_id", "equipe_id") `);
    await queryRunner.query(`ALTER TABLE "points_fair_play" ENABLE ROW LEVEL SECURITY`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_f2578b3bb773f72fe628b59a59"`);
    await queryRunner.query(`DROP INDEX "IDX_18e637303117f526c81cd8feec"`);
    await queryRunner.query(`DROP TABLE "points_fair_play"`);
  }
}
