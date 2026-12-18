import { MigrationInterface, QueryRunner } from "typeorm";

/** An injury keeps a body zone, dates and a status: the severity column is dropped (irreversible by choice). */
export class BlessuresSansGravite1797900000000 implements MigrationInterface {
    name = 'BlessuresSansGravite1797900000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "blessures" DROP COLUMN "gravite"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "blessures" ADD "gravite" character varying`);
    }

}
