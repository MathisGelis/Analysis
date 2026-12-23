import { MigrationInterface, QueryRunner } from "typeorm";

/** Club each live event is about, frozen when it is entered: the clubs of a match can change later, who may read an injury must not. */
export class ClubConcerneDirect1798100000000 implements MigrationInterface {
    name = 'ClubConcerneDirect1798100000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "evenements_direct" ADD "clubConcerne" character varying`);
        await queryRunner.query(`UPDATE "evenements_direct" SET "clubConcerne" = (SELECT CASE WHEN "evenements_direct"."cote" = 'dom' THEN "m"."club_dom" ELSE "m"."club_ext" END FROM "matchs" "m" WHERE "m"."id" = "evenements_direct"."match_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "evenements_direct" DROP COLUMN "clubConcerne"`);
    }

}
