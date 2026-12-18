// src/features/demandes-droits/demandes-droits.service.ts
//
// Registre des demandes d'exercice de droits et signalements d'erreur. Chaque creation et chaque changement de statut laisse
// une trace au journal d'audit : la reference, le type et le statut, jamais de nom.

import { randomUUID } from "node:crypto";

import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Like, Repository } from "typeorm";

import { JournalAuditService, type ActeurAudit } from "@/features/audit/journal-audit.service";
import { Joueur } from "@/features/joueurs/joueur.entity";

import { DemandeDroit } from "./demande-droit.entity";
import { echeanceDepuis, enRetard, estTerminee, type StatutDemande } from "./referentiel-demandes";

/** Signalements ouverts par compte : au-dela, le registre serait noye et le delai d'un mois des vraies demandes menace. */
export const MAX_SIGNALEMENTS_OUVERTS = 20;

@Injectable()
export class DemandesDroitsService {
  constructor(
    @InjectRepository(DemandeDroit) private demandes: Repository<DemandeDroit>,
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    private journal: JournalAuditService,
  ) {}

  /** Reference suivante de l'annee (« DR-2026-0007 ») ; l'index unique protege d'une course, on reessaie. */
  private async creer(
    champs: Omit<DemandeDroit, "id" | "reference" | "recueLe" | "echeance" | "traiteeLe" | "statut">,
    maintenant: Date,
  ): Promise<DemandeDroit> {
    const annee = maintenant.getUTCFullYear();
    for (let essai = 0; essai < 5; essai++) {
      const n = (await this.demandes.count({ where: { reference: Like(`DR-${annee}-%`) } })) + 1 + essai;
      const reference = `DR-${annee}-${String(n).padStart(4, "0")}`;
      try {
        return await this.demandes.save(
          this.demandes.create({
            ...champs,
            id: randomUUID(),
            reference,
            statut: "recue",
            recueLe: maintenant.toISOString(),
            echeance: echeanceDepuis(maintenant),
            traiteeLe: null,
          }),
        );
      } catch (e) {
        // Seule une reference deja prise (index unique) se reessaie.
        if (essai === 4 || !/unique|duplicate/i.test((e as Error).message)) throw e;
      }
    }
    throw new Error("unreachable");
  }

  /** Un compte du staff signale une erreur sur un joueur. Un doublon encore ouvert est renvoye tel quel. */
  async signaler(acteur: ActeurAudit, joueurId: string, categorie: string, maintenant = new Date()): Promise<{ reference: string }> {
    const joueur = await this.joueurs.findOne({ where: { id: joueurId }, select: { id: true } });
    if (!joueur) throw new NotFoundException("Joueur introuvable.");
    const ouvertes = await this.demandes.find({ where: { type: "signalement", cibleId: joueurId, categorie, signalePar: acteur.id } });
    const mesOuverts = await this.demandes.count({
      where: { type: "signalement", signalePar: acteur.id, statut: In(["recue", "en_cours"]) },
    });
    const doublon = ouvertes.find((d) => !estTerminee(d.statut as StatutDemande));
    if (doublon) return { reference: doublon.reference };
    if (mesOuverts >= MAX_SIGNALEMENTS_OUVERTS)
      throw new HttpException("Trop de signalements en attente de traitement.", HttpStatus.TOO_MANY_REQUESTS);
    const d = await this.creer(
      {
        type: "signalement",
        objet: "joueur",
        cibleId: joueurId,
        categorie,
        origine: "staff",
        signalePar: acteur.id,
        clubId: acteur.clubId ?? null,
      },
      maintenant,
    );
    await this.journal.noter(
      "demande_droit.signalee",
      { acteur, cible: `demande:${d.id}`, details: { reference: d.reference, categorie } },
      maintenant,
    );
    return { reference: d.reference };
  }

  /** L'administrateur enregistre une demande reçue d'une personne (par e-mail). */
  async enregistrer(
    acteur: ActeurAudit,
    type: string,
    objet: string,
    cibleId: string | undefined,
    maintenant = new Date(),
  ): Promise<DemandeDroit> {
    const d = await this.creer(
      { type, objet, cibleId: cibleId ?? null, categorie: null, origine: "personne", signalePar: acteur.id, clubId: null },
      maintenant,
    );
    await this.journal.noter(
      "demande_droit.enregistree",
      { acteur, cible: `demande:${d.id}`, details: { reference: d.reference, type, objet } },
      maintenant,
    );
    return d;
  }

  async changerStatut(acteur: ActeurAudit, id: string, statut: string, maintenant = new Date()): Promise<DemandeDroit> {
    const d = await this.demandes.findOne({ where: { id } });
    if (!d) throw new NotFoundException("Demande introuvable.");
    if (estTerminee(d.statut as StatutDemande) && !estTerminee(statut as StatutDemande))
      throw new BadRequestException("Une demande terminee ne se rouvre pas.");
    d.statut = statut;
    d.traiteeLe = estTerminee(statut as StatutDemande) ? maintenant.toISOString() : null;
    await this.demandes.save(d);
    await this.journal.noter(
      "demande_droit.statut",
      { acteur, cible: `demande:${d.id}`, details: { reference: d.reference, statut } },
      maintenant,
    );
    return d;
  }

  async lister(statut?: string, maintenant = new Date()) {
    const lignes = await this.demandes.find({ where: statut ? { statut } : {}, order: { recueLe: "DESC" }, take: 500 });
    // Les demandes des personnes d'abord (c'est leur delai qui compte), puis les plus recentes.
    lignes.sort((a, b) => Number(b.origine === "personne") - Number(a.origine === "personne"));
    return lignes.map((d) => ({ ...d, enRetard: enRetard(d.echeance, d.statut as StatutDemande, maintenant) }));
  }
}
