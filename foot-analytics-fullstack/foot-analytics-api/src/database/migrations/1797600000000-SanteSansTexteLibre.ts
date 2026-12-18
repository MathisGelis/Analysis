import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Health data minimisation. The free-text comment of an injury is dropped (it could hold a diagnosis or any medical note); the zones
 * that amount to a diagnosis (cruciate ligament, meniscus) go back to the knee; zone, gravity and status, which used to be free text,
 * are brought back to the lists the API now enforces (a close spelling is corrected, anything else is cleared: a free medical text
 * must not survive in these columns). The statuses written by the application itself (suspension) are kept.
 *
 * Irreversible on purpose: `down` only re-adds an empty `details` column, the removed comments and the cleared or merged values are
 * not restored. Take a backup before running it if the old comments must be kept somewhere.
 */
const ZONES = ["Tete", "Cou", "Epaule gauche", "Epaule droite", "Torse", "Dos", "Cotes", "Abdomen", "Bras gauche", "Bras droit", "Coude gauche", "Coude droit", "Poignet gauche", "Poignet droit", "Main gauche", "Main droite", "Hanche gauche", "Hanche droite", "Bassin", "Aine", "Cuisse gauche", "Cuisse droite", "Ischio-jambier gauche", "Ischio-jambier droit", "Quadriceps gauche", "Quadriceps droit", "Adducteurs", "Genou gauche", "Genou droit", "Mollet gauche", "Mollet droit", "Tibia gauche", "Tibia droit", "Cheville gauche", "Cheville droite", "Pied gauche", "Pied droit", "Talon gauche", "Talon droit"];
const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export class SanteSansTexteLibre1797600000000 implements MigrationInterface {
    name = 'SanteSansTexteLibre1797600000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1) Structures that amount to a diagnosis.
        await queryRunner.query(`UPDATE "blessures" SET "localisation" = 'Genou gauche' WHERE "localisation" IN ('Ligament croise gauche', 'Menisque gauche')`);
        await queryRunner.query(`UPDATE "blessures" SET "localisation" = 'Genou droit' WHERE "localisation" IN ('Ligament croise droit', 'Menisque droit')`);

        // 2) Zones: keep a value of the list (with or without the side), correct its case and accents, clear the rest.
        const bases = ZONES.map((z) => z.replace(/ (gauche|droite|droit)$/, ""));
        const acceptees = new Map<string, string>();
        for (const z of [...ZONES, ...bases]) acceptees.set(sansAccent(z), z);
        const lignes: { id: string; localisation: string | null }[] = await queryRunner.query(`SELECT "id", "localisation" FROM "blessures" WHERE "localisation" IS NOT NULL`);
        for (const l of lignes) {
            if (l.localisation && ZONES.includes(l.localisation)) continue;
            const canonique = acceptees.get(sansAccent((l.localisation ?? "").trim())) ?? null;
            if (canonique === l.localisation) continue;
            const litteral = (v: string | null) => (v === null ? "NULL" : `'${v.replace(/'/g, "''")}'`);
            await queryRunner.query(`UPDATE "blessures" SET "localisation" = ${litteral(canonique)} WHERE "id" = ${litteral(l.id)}`);
        }

        // 3) Gravity: Legere, Moyenne or Grave.
        await queryRunner.query(`UPDATE "blessures" SET "gravite" = 'Legere' WHERE LOWER("gravite") IN ('legere', 'légère', 'legère', 'faible', 'mineure')`);
        await queryRunner.query(`UPDATE "blessures" SET "gravite" = 'Moyenne' WHERE LOWER("gravite") IN ('moyenne', 'moderee', 'modérée', 'modéree')`);
        await queryRunner.query(`UPDATE "blessures" SET "gravite" = 'Grave' WHERE LOWER("gravite") IN ('grave', 'severe', 'sévère')`);
        await queryRunner.query(`UPDATE "blessures" SET "gravite" = NULL WHERE "gravite" IS NOT NULL AND "gravite" NOT IN ('Legere', 'Moyenne', 'Grave')`);

        // 4) Status: Indisponible, Reprise, Retabli (or Suspendu, written by the application).
        await queryRunner.query(`UPDATE "blessures" SET "statut" = 'Reprise' WHERE LOWER("statut") LIKE 'reprise%'`);
        await queryRunner.query(`UPDATE "blessures" SET "statut" = 'Retabli' WHERE LOWER("statut") IN ('retabli', 'rétabli', 'retablie', 'guéri', 'gueri')`);
        await queryRunner.query(`UPDATE "blessures" SET "statut" = 'Indisponible' WHERE LOWER("statut") IN ('indisponible', 'blessé', 'blesse')`);
        await queryRunner.query(`UPDATE "blessures" SET "statut" = 'Indisponible' WHERE "statut" IS NOT NULL AND "statut" NOT IN ('Indisponible', 'Reprise', 'Retabli', 'Suspendu')`);

        // 5) The free-text comment.
        await queryRunner.query(`ALTER TABLE "blessures" DROP COLUMN "details"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "blessures" ADD "details" text`);
    }

}
