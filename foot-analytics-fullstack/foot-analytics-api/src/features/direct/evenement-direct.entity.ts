import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";

/**
 * Evenement saisi pendant le match. L'identifiant est fabrique par l'appareil : rejouer la meme requete (reseau coupe, saisie hors ligne) ne cree jamais de doublon.
 * Un evenement supprime n'est pas efface (annuler puis restaurer reste possible, le journal reste complet). `cote` : « dom » ou « ext », comme la feuille de match ;
 * zones de l'equipe qui joue ; joueurs reperes par numero de maillot, avec nom et fiche si connus (un adversaire n'a que son numero).
 */
@Entity("evenements_direct")
export class EvenementDirect {
  @PrimaryColumn({ type: "varchar" }) id: string;
  @Index() @Column({ name: "match_id", type: "varchar" }) matchId: string;
  @Column({ type: "varchar" }) cote: "dom" | "ext";
  @Column({ type: "varchar" }) type: string;
  @Column({ type: "varchar", nullable: true }) resultat: string | null;
  @Column({ type: "int" }) periode: number;
  @Column({ type: "int" }) minute: number;
  @Column({ type: "int", nullable: true }) joueurNumero: number | null;
  @Column({ type: "varchar", nullable: true }) joueurNom: string | null;
  @Column({ type: "varchar", nullable: true }) joueurId: string | null;
  /** Le passeur d'un but, le joueur qui entre sur un remplacement. */
  @Column({ type: "int", nullable: true }) joueur2Numero: number | null;
  @Column({ type: "varchar", nullable: true }) joueur2Nom: string | null;
  @Column({ type: "varchar", nullable: true }) joueur2Id: string | null;
  @Column({ type: "int", nullable: true }) zoneTier: number | null;
  @Column({ type: "int", nullable: true }) zoneCouloir: number | null;
  @Column({ type: "int", nullable: true }) zoneCadre: number | null;
  /** Position exacte d'un tir, sur le terrain entier vu de l'equipe qui joue : posX de 0 (son but) a 1 (le but adverse), posY de 0 (gauche) a 1 (droite). Absente des tirs saisis par zone. */
  @Column({ name: "pos_x", type: "float", nullable: true }) posX: number | null;
  @Column({ name: "pos_y", type: "float", nullable: true }) posY: number | null;
  /** Le contexte du jeu (attaque placee, recuperation haute, CPA...) : une liste de libelles courts, choisis par le staff. */
  @Column({ type: "simple-json" }) contextes: string[];
  @Column({ type: "varchar", nullable: true }) auteurId: string | null;
  /** ISO ; nul = l'evenement compte. */
  @Column({ type: "varchar", nullable: true }) supprimeLe: string | null;
  @CreateDateColumn() creeLe: Date;
  @UpdateDateColumn() modifieLe: Date;
}
