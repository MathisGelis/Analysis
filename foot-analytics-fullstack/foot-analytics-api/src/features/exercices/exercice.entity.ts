// src/features/exercices/exercice.entity.ts

import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";

import type { ElementSchema } from "./schema-exercice";

/**
 * A training exercise of the library. `clubId` null = an example shipped with the app (read-only, visible to every
 * club); otherwise the exercise belongs to that club, shared by all its coaches. Lists are stored as JSON text
 * ("simple-json"), portable between SQLite and PostgreSQL.
 */
@Entity("exercices")
export class Exercice {
  @PrimaryColumn({ type: "varchar" }) id: string;
  @Index() @Column({ name: "club_id", type: "varchar", nullable: true }) clubId: string | null;
  /** Personal data (a coach's account id). No foreign key on purpose: the exercise outlives the account. */
  @Column({ name: "auteur_id", type: "varchar", nullable: true }) auteurId: string | null;
  /** Personal data: display name of the author at creation ("Julien M.": first name and initial), so the library never joins on accounts. */
  @Column({ name: "auteur_nom", type: "varchar", nullable: true }) auteurNom: string | null;
  @Column({ type: "varchar" }) nom: string;
  @Column({ type: "simple-json" }) themes: string[];
  @Column({ type: "simple-json" }) categories: string[];
  @Column({ name: "duree_min", type: "int", default: 15 }) dureeMin: number;
  @Column({ name: "nb_joueurs", type: "int", default: 10 }) nbJoueurs: number;
  /** Target perceived exertion, 1 to 10 (feeds the estimated load of a session). */
  @Column({ type: "int", default: 5 }) rpe: number;
  @Column({ type: "varchar", nullable: true }) terrain: string | null;
  @Column({ type: "text", nullable: true }) objectif: string | null;
  @Column({ type: "text", nullable: true }) consignes: string | null;
  @Column({ type: "text", nullable: true }) variantes: string | null;
  @Column({ name: "points_attention", type: "text", nullable: true }) pointsAttention: string | null;
  @Column({ type: "simple-json" }) schema: ElementSchema[];
  /** Equipment added by hand (what the diagram cannot show): stopwatch, water bottles... */
  @Column({ name: "materiel_manuel", type: "simple-json" }) materielManuel: string[];
  @CreateDateColumn({ name: "cree_le" }) creeLe: Date;
  @UpdateDateColumn({ name: "modifie_le" }) modifieLe: Date;
}
