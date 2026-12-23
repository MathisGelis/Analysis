import { MigrationInterface, QueryRunner } from "typeorm";

/** Single-use activation link of an account: hash of its token and expiry. Nullable: existing accounts have no link. */
export class LienActivationCompte1798200000000 implements MigrationInterface {
    name = 'LienActivationCompte1798200000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "activationEmpreinte" character varying`);
        await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "activationExpireLe" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "activationExpireLe"`);
        await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "activationEmpreinte"`);
    }

}
