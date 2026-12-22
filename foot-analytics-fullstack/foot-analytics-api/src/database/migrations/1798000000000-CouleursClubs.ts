import { MigrationInterface, QueryRunner } from "typeorm";

/** Second club colour and where the colours come from (match sheet or chosen by hand). Nullable columns: existing clubs are unchanged. */
export class CouleursClubs1798000000000 implements MigrationInterface {
    name = 'CouleursClubs1798000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "clubs" ADD "couleur2" character varying`);
        await queryRunner.query(`ALTER TABLE "clubs" ADD "couleursSource" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "clubs" DROP COLUMN "couleursSource"`);
        await queryRunner.query(`ALTER TABLE "clubs" DROP COLUMN "couleur2"`);
    }

}
