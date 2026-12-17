// src/features/effacements/effacement-joueur.entity.ts

import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Marqueur d'effacement : ce qu'il faut savoir pour qu'une feuille de match importee de nouveau ne ramene pas le nom d'une personne
 * deja effacee (droit a l'effacement, opposition). On ne garde JAMAIS le nom ni la licence : seulement une empreinte HMAC-SHA256
 * (cle secrete du serveur, voir `empreinte`), donc impossible a deviner a partir d'une liste de noms ou de licences.
 *
 * `type` :
 *   - "licence"      : empreinte de la licence (une ligne qui la porte est neutralisee) ;
 *   - "nom"          : club + nom + prenom, pour les lignes SANS licence (le type fait partie de l'entree du HMAC) ;
 *   - "nom-tous"     : idem, pour une personne effacee qui n'avait pas de licence : toute ligne de son club portant ce nom ;
 *   - "evenement"    : club + nom ecrit dans un evenement (les deux ordres, « NOM Prenom » et « Prenom NOM »).
 * Conserve 5 ans (comme les feuilles de match), puis purge.
 */
@Entity("effacements_joueurs")
export class EffacementJoueur {
  @PrimaryColumn({ type: "varchar" }) id: string;
  @Index({ unique: true }) @Column({ type: "varchar" }) empreinte: string;
  @Column({ type: "varchar" }) type: string;
  @Column({ name: "cree_le", type: "varchar" }) creeLe: string;
}
