import { MigrationInterface, QueryRunner } from "typeorm";

/** Planned training sessions (library exercises placed on a day): table locked (RLS without policy), read by the API only. */
export class PlanningSeances1797433333691 implements MigrationInterface {
    name = 'PlanningSeances1797433333691'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "seances_planifiees" ("id" character varying NOT NULL, "equipe_id" character varying NOT NULL, "date" character varying NOT NULL, "heure" character varying NOT NULL, "duree_prevue_min" integer NOT NULL DEFAULT '90', "objectif" character varying, "blocs" text NOT NULL, "simultane" boolean NOT NULL DEFAULT false, "cree_le" TIMESTAMP NOT NULL DEFAULT now(), "modifie_le" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_5b017387e1ed0e08bea934d0bdf" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b903c274deab05a2828d3f5231" ON "seances_planifiees" ("equipe_id", "date") `);
        await queryRunner.query(`ALTER TABLE "seances_planifiees" ENABLE ROW LEVEL SECURITY`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "IDX_b903c274deab05a2828d3f5231"`);
        await queryRunner.query(`DROP TABLE "seances_planifiees"`);
    }

}
