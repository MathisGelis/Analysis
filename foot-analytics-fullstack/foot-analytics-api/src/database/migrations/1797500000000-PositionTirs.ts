import { MigrationInterface, QueryRunner } from "typeorm";

/** Exact position of a shot entered in live (0..1 on the whole pitch): two nullable columns, old shots keep their zone only. */
export class PositionTirs1797500000000 implements MigrationInterface {
    name = 'PositionTirs1797500000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "evenements_direct" ADD "pos_x" double precision`);
        await queryRunner.query(`ALTER TABLE "evenements_direct" ADD "pos_y" double precision`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "evenements_direct" DROP COLUMN "pos_y"`);
        await queryRunner.query(`ALTER TABLE "evenements_direct" DROP COLUMN "pos_x"`);
    }

}
