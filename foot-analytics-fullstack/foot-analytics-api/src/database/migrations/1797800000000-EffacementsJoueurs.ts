import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Suppression list for erased people (#103): keyed hashes only (HMAC-SHA256), never a name or a licence, so that re-importing a match
 * sheet does not bring an erased name back. Table locked (RLS without policy), read by the API only.
 */
export class EffacementsJoueurs1797800000000 implements MigrationInterface {
    name = 'EffacementsJoueurs1797800000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "effacements_joueurs" ("id" character varying NOT NULL, "empreinte" character varying NOT NULL, "type" character varying NOT NULL, "cree_le" character varying NOT NULL, CONSTRAINT "PK_41d17e7cea75f81e166d51ad04c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_b4230971e4d8e03ec17d4b900b" ON "effacements_joueurs" ("empreinte") `);
        await queryRunner.query(`ALTER TABLE "effacements_joueurs" ENABLE ROW LEVEL SECURITY`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "IDX_b4230971e4d8e03ec17d4b900b"`);
        await queryRunner.query(`DROP TABLE "effacements_joueurs"`);
    }

}
