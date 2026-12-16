// src/features/planning-seances/seance-planifiee.entity.ts

import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";

/** One exercise of the library placed in a planned session, in order. The exercise is referenced by id (no foreign key: it may be deleted later). */
export interface BlocSeance {
  exerciceId: string;
}

/**
 * A training session planned for a team on a given day, made of library exercises. Private to the team: only an account that
 * manages the team reads or changes it. The real session (presence, felt effort) stays in `entrainements`.
 */
@Entity("seances_planifiees")
@Index(["equipeId", "date"])
export class SeancePlanifiee {
  @PrimaryColumn({ type: "varchar" }) id: string;
  @Column({ name: "equipe_id", type: "varchar" }) equipeId: string;
  /** "YYYY-MM-DD" */
  @Column({ type: "varchar" }) date: string;
  /** "HH:MM" */
  @Column({ type: "varchar" }) heure: string;
  /** Length of the session in minutes: the time the coach has, whether or not the exercises fill it. */
  @Column({ name: "duree_prevue_min", type: "int", default: 90 }) dureePrevueMin: number;
  @Column({ type: "varchar", nullable: true }) objectif: string | null;
  @Column({ type: "simple-json" }) blocs: BlocSeance[];
  /** True when the workshops are set up at the same time (equipment adds up) rather than one after the other (equipment is reused). */
  @Column({ type: "boolean", default: false }) simultane: boolean;
  @CreateDateColumn({ name: "cree_le" }) creeLe: Date;
  @UpdateDateColumn({ name: "modifie_le" }) modifieLe: Date;
}
