// Gestion des saisons. AUTO-CLONE : a chaque creation d'une saison (POST /saisons ou ensureForDate, declenche par l'import FMI), les equipes de
// la saison anterieure la plus recente sont clonees ; effectif vide, seules les meta-equipes (nom, categorie, division, poule, competitionLibelle) passent.

import { Injectable, NotFoundException, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { anneeDebutPourDate, nomSaison } from "@/common/saison-date";
import { EquipesService } from "@/features/equipes/equipes.service";

import { Saison } from "./saison.entity";
import { CreateSaisonDto, UpdateSaisonDto } from "./saisons.dto";

@Injectable()
export class SaisonsService {
  private readonly log = new Logger(SaisonsService.name);

  constructor(
    @InjectRepository(Saison) private repo: Repository<Saison>,
    private equipesService: EquipesService,
  ) {}

  findAll() {
    return this.repo.find({ order: { anneeDebut: "DESC" } });
  }
  async findOne(id: string) {
    const s = await this.repo.findOne({ where: { id } });
    if (!s) throw new NotFoundException(`Saison ${id} introuvable`);
    return s;
  }
  findActive() {
    return this.repo.findOne({ where: { actif: true } });
  }

  /** Saison anterieure la plus recente, par anneeDebut decroissante. */
  private async findPrevious(saison: Saison): Promise<Saison | null> {
    const candidates = await this.repo.find({ order: { anneeDebut: "DESC" } });
    return (
      candidates.find(
        (s) =>
          s.id !== saison.id &&
          typeof s.anneeDebut === "number" &&
          typeof saison.anneeDebut === "number" &&
          s.anneeDebut < saison.anneeDebut,
      ) ?? null
    );
  }

  /**
   * Cherche une autre saison ayant des equipes pour ce club, par anneeDebut decroissante (robuste a un `anneeDebut` mal renseigne).
   */
  private async findSaisonSourceAvecEquipes(nouvelle: Saison, clubId: string): Promise<Saison | null> {
    const all = await this.repo.find({
      order: { anneeDebut: "DESC" },
    });
    for (const s of all) {
      if (s.id === nouvelle.id) continue;
      // Compte les equipes de ce club sur cette saison via requete
      // raw pour eviter d'injecter equipesRepo (couplage minimal).
      const count = await this.repo.manager
        .createQueryBuilder()
        .select("COUNT(*)", "count")
        .from("equipes", "e")
        .where("e.club_id = :cid", { cid: clubId })
        .andWhere("e.saison_id = :sid", { sid: s.id })
        .getRawOne();
      const n = parseInt(count?.count ?? "0", 10);
      if (n > 0) return s;
    }
    return null;
  }

  /**
   * Apres creation d'une saison, clone les meta-equipes (sans joueurs) de la saison anterieure ; idempotent, tolerant aux erreurs.
   * `clubId` : clone pour ce seul club ; absent : pour tous les clubs qui avaient des equipes sur la saison anterieure.
   */
  async autoCloneEquipesFromPreviousSaison(nouvelle: Saison, clubId?: string) {
    try {
      // Cas cible : on cherche la saison anterieure ayant des equipes
      // pour CE club. Robuste au cas ou anneeDebut est mal typee.
      if (clubId) {
        const src = await this.findSaisonSourceAvecEquipes(nouvelle, clubId);
        this.log.debug(
          `[autoClone] club=${clubId} nouvelle=${nouvelle.id} (${nouvelle.nom}) -> source trouvee: ${src?.id ?? "NULL"} (${src?.nom ?? "-"})`,
        );
        if (!src) {
          return {
            clubs: 0,
            creees: 0,
            existaient: 0,
            message: `Aucune saison anterieure avec des equipes pour le club ${clubId}. Verifie que ton club a bien des equipes sur une saison anterieure.`,
          };
        }
        const r = await this.equipesService.cloneSaison({
          clubId,
          fromSaisonId: src.id,
          toSaisonId: nouvelle.id,
        });
        this.log.debug(
          `[autoClone] clone ${src.nom} -> ${nouvelle.nom} pour club ${clubId} : ${r.creees} creees, ${r.existaient} existaient`,
        );
        return {
          clubs: r.creees > 0 || r.existaient > 0 ? 1 : 0,
          creees: r.creees,
          existaient: r.existaient,
          fromSaisonId: src.id,
          toSaisonId: nouvelle.id,
          fromSaisonNom: src.nom,
        };
      }

      // Cas auto-trigger (creation saison sans clubId) : clone pour tous.
      const prev = await this.findPrevious(nouvelle);
      if (!prev) {
        return {
          clubs: 0,
          creees: 0,
          existaient: 0,
          message: "Aucune saison anterieure trouvee.",
        };
      }
      const r = await this.equipesService.cloneSaisonForAllClubs({
        fromSaisonId: prev.id,
        toSaisonId: nouvelle.id,
      });
      return { ...r, fromSaisonId: prev.id, toSaisonId: nouvelle.id, fromSaisonNom: prev.nom };
    } catch (err) {
      this.log.error(`[autoClone] echec : ${(err as Error).message}`, (err as Error).stack);
      return { error: (err as Error).message };
    }
  }

  /** Cree ou retrouve la saison qui contient la date donnee.
   *  Convention foot : N/N+1 = aout N -> juin N+1.
   *  Auto-clone declenche si nouvelle saison creee ici. */
  async ensureForDate(dateStr: string): Promise<Saison | null> {
    const debut = anneeDebutPourDate(dateStr);
    if (debut == null) return null;
    const nom = nomSaison(debut);
    let s = await this.repo.findOne({ where: { nom } });
    if (s) return s;
    s = await this.repo.save(
      this.repo.create({
        nom,
        anneeDebut: debut,
        actif: false,
        statut: "en_cours",
      }),
    );
    await this.autoCloneEquipesFromPreviousSaison(s);
    return s;
  }
  async create(dto: CreateSaisonDto) {
    const s = await this.repo.save(this.repo.create(dto));
    if (dto.actif) await this.activer(s.id);
    await this.autoCloneEquipesFromPreviousSaison(s);
    return this.findOne(s.id);
  }
  async update(id: string, dto: UpdateSaisonDto) {
    const s = await this.findOne(id);
    Object.assign(s, dto);
    return this.repo.save(s);
  }
  async activer(id: string) {
    await this.findOne(id);
    // Une seule saison active : on desactive celles qui le sont (TypeORM refuse un update sans critere).
    await this.repo.update({ actif: true }, { actif: false });
    await this.repo.update(id, { actif: true });
    return this.findOne(id);
  }
  async remove(id: string) {
    await this.findOne(id);
    await this.repo.delete(id);
    return { ok: true, id };
  }
}
