// src/features/demandes-droits/demande-droit.entity.ts

import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Une demande d'exercice de droits (acces, rectification, effacement, opposition, contestation d'un calcul) ou un
 * signalement d'erreur du staff. Registre de suivi : reference, type, objet, echeance et issue.
 *
 * Minimisation : jamais de nom ni de texte libre. `cibleId` est un identifiant technique (joueur, compte...). La personne
 * est retrouvee par la reference qu'on lui a communiquee. Dates : chaines ISO 8601 (UTC).
 */
@Entity("demandes_droits")
export class DemandeDroit {
  @PrimaryColumn({ type: "varchar" }) id: string;
  /** « DR-2026-0007 » : communiquee a la personne. */
  @Index({ unique: true }) @Column({ type: "varchar" }) reference: string;
  @Column({ type: "varchar" }) type: string;
  @Column({ type: "varchar" }) objet: string;
  @Column({ name: "cible_id", type: "varchar", nullable: true }) cibleId: string | null;
  /** Categorie d'un signalement du staff. */
  @Column({ type: "varchar", nullable: true }) categorie: string | null;
  /** « staff » (signalement d'un compte) ou « personne » (demande recue, saisie par l'administrateur). */
  @Column({ type: "varchar" }) origine: string;
  @Index() @Column({ type: "varchar" }) statut: string;
  @Column({ name: "recue_le", type: "varchar" }) recueLe: string;
  @Column({ type: "varchar" }) echeance: string;
  @Column({ name: "traitee_le", type: "varchar", nullable: true }) traiteeLe: string | null;
  @Column({ name: "signale_par", type: "varchar", nullable: true }) signalePar: string | null;
  @Column({ name: "club_id", type: "varchar", nullable: true }) clubId: string | null;
}
