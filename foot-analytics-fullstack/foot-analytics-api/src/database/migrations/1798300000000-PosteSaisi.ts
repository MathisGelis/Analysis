import { MigrationInterface, QueryRunner } from "typeorm";

/** Whether the staff chose the position by hand; otherwise it is recomputed from the shirt numbers of every match. */
export class PosteSaisi1798300000000 implements MigrationInterface {
    name = 'PosteSaisi1798300000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "joueurs" ADD "posteSaisi" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "joueurs" DROP COLUMN "posteSaisi"`);
    }

}
