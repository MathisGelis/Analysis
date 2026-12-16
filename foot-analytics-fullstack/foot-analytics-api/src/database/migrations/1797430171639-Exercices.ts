import { MigrationInterface, QueryRunner } from "typeorm";

/** Exercise library: shipped examples (club_id null) and the exercises shared by a club's coaches. Table locked (RLS without policy), read by the API only. */
export class Exercices1797430171639 implements MigrationInterface {
    name = 'Exercices1797430171639'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "exercices" ("id" character varying NOT NULL, "club_id" character varying, "auteur_id" character varying, "auteur_nom" character varying, "nom" character varying NOT NULL, "themes" text NOT NULL, "categories" text NOT NULL, "duree_min" integer NOT NULL DEFAULT '15', "nb_joueurs" integer NOT NULL DEFAULT '10', "rpe" integer NOT NULL DEFAULT '5', "terrain" character varying, "objectif" text, "consignes" text, "variantes" text, "points_attention" text, "schema" text NOT NULL, "materiel_manuel" text NOT NULL, "cree_le" TIMESTAMP NOT NULL DEFAULT now(), "modifie_le" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_eff59bcb35c452829a0836c1a9e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_f230aa8aeaf9bd9364047ea528" ON "exercices" ("club_id") `);
        await queryRunner.query(`ALTER TABLE "exercices" ENABLE ROW LEVEL SECURITY`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "IDX_f230aa8aeaf9bd9364047ea528"`);
        await queryRunner.query(`DROP TABLE "exercices"`);
    }

}
