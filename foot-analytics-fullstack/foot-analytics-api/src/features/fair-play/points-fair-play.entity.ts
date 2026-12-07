// src/features/fair-play/points-fair-play.entity.ts

import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Sanctions of one team of a league, counted by hand by a club's staff (fair-play points). Private to the club that
 * entered them (`clubId`): another club never reads them. `equipeSaisieId` is the team of that club whose league
 * the table is for; `equipeId` is the team the counts are about (possibly the same one).
 */
@Entity("points_fair_play")
@Index(["equipeSaisieId", "equipeId"], { unique: true })
export class PointsFairPlay {
  @PrimaryColumn({ type: "varchar" }) id: string;
  @Index() @Column({ name: "club_id" }) clubId: string;
  @Column({ name: "equipe_saisie_id" }) equipeSaisieId: string;
  @Column({ name: "equipe_id" }) equipeId: string;
  /** Sanctions per suspension length, in the order of DUREES. */
  @Column({ type: "int", default: 0 }) s1: number;
  @Column({ type: "int", default: 0 }) s2: number;
  @Column({ type: "int", default: 0 }) s3: number;
  @Column({ type: "int", default: 0 }) s4a7: number;
  @Column({ type: "int", default: 0 }) s8a6m: number;
  @Column({ type: "int", default: 0 }) s6ma2a: number;
}
