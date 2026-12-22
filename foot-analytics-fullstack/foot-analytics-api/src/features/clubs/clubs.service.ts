// src/features/clubs/clubs.service.ts

import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { Club } from "./club.entity";
import { COULEUR_HEXA, UpsertClubDto } from "./clubs.dto";

/** Choisir une couleur a la main la protege des feuilles importees ensuite. */
const sourceManuelle = (dto: Partial<UpsertClubDto>) =>
  dto.couleur !== undefined || dto.couleur2 !== undefined ? { couleursSource: "manuel" as const } : {};

@Injectable()
export class ClubsService {
  constructor(@InjectRepository(Club) private repo: Repository<Club>) {}

  findAll() {
    return this.repo.find({ order: { nom: "ASC" } });
  }
  async findOne(id: string) {
    const c = await this.repo.findOne({ where: { id } });
    if (!c) throw new NotFoundException(`Club ${id} introuvable`);
    return c;
  }
  create(dto: UpsertClubDto) {
    return this.repo.save(this.repo.create({ ...dto, ...sourceManuelle(dto) }));
  }
  async update(id: string, dto: Partial<UpsertClubDto>) {
    const c = await this.findOne(id);
    Object.assign(c, dto, sourceManuelle(dto));
    return this.repo.save(c);
  }

  /**
   * Couleurs lues sur l'ecusson d'une feuille de match (la principale d'abord). Une couleur choisie a la main n'est jamais
   * remplacee ; rien n'est ecrit si la feuille n'en donne pas ou si elles sont deja les memes.
   */
  async noterCouleursFmi(id: string, couleurs: unknown): Promise<boolean> {
    const lues = (Array.isArray(couleurs) ? couleurs : []).filter((c): c is string => typeof c === "string" && COULEUR_HEXA.test(c));
    if (lues.length === 0) return false;
    const club = await this.findOne(id);
    if (club.couleursSource === "manuel") return false;
    const [couleur, couleur2 = null] = lues;
    if (club.couleursSource === "fmi" && club.couleur === couleur && club.couleur2 === couleur2) return false;
    await this.repo.update({ id }, { couleur, couleur2, couleursSource: "fmi" });
    return true;
  }
  async remove(id: string) {
    await this.repo.remove(await this.findOne(id));
    return { ok: true, id };
  }
}
