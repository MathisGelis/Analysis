// src/features/derivation/reconstruction-tache.service.ts
//
// Reconstruction des donnees derivees (effectifs, classement, arbitres, entraineurs) en TACHE DE FOND. Sur la base
// hebergee, elle peut durer plus de 2 minutes : le relais Vercel -> Render coupe alors la requete (502) alors que le
// travail continue. La route lance donc la tache et repond tout de suite ; l'ecran suit son etat.
//
// Une seule reconstruction a la fois : une demande pendant qu'elle tourne la fait relancer une fois a la fin (pour
// tenir compte des feuilles importees entre-temps), sous le meme identifiant. Les taches ne survivent pas a un
// redemarrage de l'API (une tache inconnue est rapportee comme telle : on peut la relancer).
//
// Apres un import de feuilles, tout compte importateur a droit a UNE reconstruction (voir `noterImport`) : son ecran la demande
// a la fin du lot. S'il a ferme l'onglet entre-temps, elle part toute seule DELAI_SANS_DEMANDE_MS apres le dernier import.

import { randomUUID } from "crypto";

import { ForbiddenException, Injectable, Logger, OnModuleDestroy } from "@nestjs/common";

import { DerivationService } from "./derivation.service";

export type StatutTache = "en_cours" | "terminee" | "echec";

export interface EtatTache {
  id: string;
  statut: StatutTache;
  debut: string;
  fin: string | null;
  resultat: Awaited<ReturnType<DerivationService["rebuildAll"]>> | null;
  erreur: string | null;
}

/** Taches terminees gardees pour etre relues (les plus recentes). */
const HISTORIQUE = 20;

/** Assez long pour laisser passer la feuille suivante du lot, meme un scan lu lentement. */
export const DELAI_SANS_DEMANDE_MS = 2 * 60_000;

@Injectable()
export class ReconstructionTacheService implements OnModuleDestroy {
  private readonly log = new Logger(ReconstructionTacheService.name);
  private readonly taches = new Map<string, EtatTache>();
  private enCours: { id: string; aRelancer: boolean } | null = null;

  /** Comptes qui ont importe une feuille et n'ont pas encore demande leur reconstruction. */
  private readonly importateurs = new Set<string>();
  /** Arme tant que des feuilles importees attendent une reconstruction. */
  private minuterie: NodeJS.Timeout | null = null;

  constructor(private derivation: DerivationService) {}

  onModuleDestroy() {
    this.desarmer();
  }

  /** Une feuille vient d'etre importee sans recalcul par ce compte : la reconstruction est due. */
  noterImport(compteId: string): void {
    this.importateurs.add(compteId);
    this.desarmer();
    this.minuterie = setTimeout(() => this.lancer(), DELAI_SANS_DEMANDE_MS);
    this.minuterie.unref();
  }

  /** La reconstruction demandee par un importateur a la fin de son lot ; 403 pour un compte qui n'a rien importe. */
  lancerApresImport(compteId: string): EtatTache {
    if (!this.importateurs.delete(compteId)) throw new ForbiddenException("Opération réservée aux administrateurs.");
    // Plus rien n'attend : une autre demande, ou la minuterie, a deja pris ces feuilles en compte. On suit sa tache.
    const derniere = [...this.taches.values()].at(-1);
    return this.minuterie || !derniere || derniere.statut === "echec" ? this.lancer() : derniere;
  }

  private desarmer() {
    if (this.minuterie) clearTimeout(this.minuterie);
    this.minuterie = null;
  }

  /** Lance la reconstruction (ou rejoint celle qui tourne) et rend son etat initial. */
  lancer(): EtatTache {
    this.desarmer();
    if (this.enCours) {
      this.enCours.aRelancer = true;
      return this.taches.get(this.enCours.id)!;
    }
    const etat: EtatTache = {
      id: randomUUID(),
      statut: "en_cours",
      debut: new Date().toISOString(),
      fin: null,
      resultat: null,
      erreur: null,
    };
    this.taches.set(etat.id, etat);
    this.enCours = { id: etat.id, aRelancer: false };
    void this.executer(etat);
    this.oublierAnciennes();
    return etat;
  }

  etat(id: string): EtatTache | null {
    return this.taches.get(id) ?? null;
  }

  private async executer(etat: EtatTache): Promise<void> {
    try {
      do {
        this.enCours!.aRelancer = false;
        etat.resultat = await this.derivation.rebuildAll();
      } while (this.enCours!.aRelancer);
      etat.statut = "terminee";
    } catch (e) {
      etat.statut = "echec";
      etat.erreur = (e as Error).message;
      this.log.error(`Reconstruction en tache de fond echouee : ${etat.erreur}`);
    } finally {
      etat.fin = new Date().toISOString();
      this.enCours = null;
    }
  }

  private oublierAnciennes() {
    const finies = [...this.taches.values()].filter((t) => t.statut !== "en_cours");
    for (const t of finies.slice(0, Math.max(0, finies.length - HISTORIQUE))) this.taches.delete(t.id);
  }
}
