import { MigrationInterface, QueryRunner } from "typeorm";

/** Register of rights requests and error reports: no names, no free text. Table locked (RLS without policy), read by the API only. */
export class DemandesDroits1797700000000 implements MigrationInterface {
    name = 'DemandesDroits1797700000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "demandes_droits" ("id" character varying NOT NULL, "reference" character varying NOT NULL, "type" character varying NOT NULL, "objet" character varying NOT NULL, "cible_id" character varying, "categorie" character varying, "origine" character varying NOT NULL, "statut" character varying NOT NULL, "recue_le" character varying NOT NULL, "echeance" character varying NOT NULL, "traitee_le" character varying, "signale_par" character varying, "club_id" character varying, CONSTRAINT "PK_782faca601323651a704fb968f6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_dc15fd92b4ea0ee1a89932740d" ON "demandes_droits" ("reference") `);
        await queryRunner.query(`CREATE INDEX "IDX_0cfdbd926cf8e92b201b33c10b" ON "demandes_droits" ("statut") `);
        await queryRunner.query(`ALTER TABLE "demandes_droits" ENABLE ROW LEVEL SECURITY`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "IDX_0cfdbd926cf8e92b201b33c10b"`);
        await queryRunner.query(`DROP INDEX "IDX_dc15fd92b4ea0ee1a89932740d"`);
        await queryRunner.query(`DROP TABLE "demandes_droits"`);
    }

}
