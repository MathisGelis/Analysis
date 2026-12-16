import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Buts et passes decisives saisis a la main pour un joueur DANS UNE EQUIPE (donc une saison) : les FMI ne listent pas toujours
 * les buteurs, et la saisie ne deborde pas sur les autres saisons. null = pas de saisie, calcul depuis les feuilles.
 */
@Entity("stats_joueur_equipe")
@Index(["joueurId", "equipeId"], { unique: true })
export class StatJoueurEquipe {
  @PrimaryColumn({ type: "varchar" }) id: string;
  @Column({ name: "joueur_id" }) joueurId: string;
  @Column({ name: "equipe_id" }) equipeId: string;
  @Column({ type: "int", nullable: true }) buts: number | null;
  @Column({ type: "int", nullable: true }) passesDecisives: number | null;
}
