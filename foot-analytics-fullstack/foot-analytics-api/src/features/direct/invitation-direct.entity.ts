import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Invitation a saisir le direct d'UN match : lien a usage unique. Seules les empreintes (SHA-256) du jeton et de la session sont gardees : la base ne permet jamais
 * de reconstituer un lien. Il s'ouvre une seule fois (`ouvertLe`) et donne une session liee a l'appareil, valable jusqu'a `expireLe` ou revocation. L'invite agit au nom de
 * la personne qui l'a invitee (`creePar`) et n'atteint que le direct de ce match (jamais le reste de l'application ni les donnees medicales).
 */
@Entity("invitations_direct")
export class InvitationDirect {
  @PrimaryColumn({ type: "varchar" }) id: string;
  @Index() @Column({ name: "match_id", type: "varchar" }) matchId: string;
  @Column({ type: "varchar" }) creePar: string;
  @Column({ type: "varchar" }) libelle: string;
  @Column({ type: "boolean", default: false }) peutChrono: boolean;
  @Index({ unique: true }) @Column({ type: "varchar" }) jetonEmpreinte: string;
  @Index() @Column({ type: "varchar", nullable: true }) sessionEmpreinte: string | null;
  @Column({ type: "varchar" }) expireLe: string;
  @Column({ type: "varchar", nullable: true }) ouvertLe: string | null;
  @Column({ type: "varchar", nullable: true }) revoqueLe: string | null;
  @Column({ type: "varchar", nullable: true }) derniereActiviteLe: string | null;
  @CreateDateColumn() creeLe: Date;
}
