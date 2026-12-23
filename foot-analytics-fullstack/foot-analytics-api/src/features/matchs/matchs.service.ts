// src/features/matchs/matchs.service.ts

import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Repository } from "typeorm";

import { JournalAuditService } from "@/features/audit/journal-audit.service";
import { EffacementsService } from "@/features/effacements/effacements.service";

import { Composition } from "./composition.entity";
import { EvenementMatch } from "./evenement-match.entity";
import { Match } from "./match.entity";
import { choisirProgramme, programmeIdentique, STATUTS_PROGRAMMES } from "./programme";
import { estFormationInventee, formationValide, normaliserFormation } from "./systeme";
import { UpsertMatchDto, UpdateMatchDto } from "./matchs.dto";

/**
 * Les deux dispositifs d'un match saisis par le staff : espaces retires, vide -> null (effacement), valeur qui
 * n'est pas un dispositif (2 a 5 lignes, dix joueurs de champ) refusee.
 */
function dispositifsSaisis(dto: { formationDom?: string; formationExt?: string }): {
  formationDom?: string | null;
  formationExt?: string | null;
} {
  const res: { formationDom?: string | null; formationExt?: string | null } = {};
  for (const cle of ["formationDom", "formationExt"] as const) {
    if (dto[cle] === undefined) continue;
    const v = normaliserFormation(dto[cle]);
    if (v !== null && !formationValide(v)) {
      throw new BadRequestException(`Dispositif invalide : "${dto[cle]}" (attendu par exemple 4-3-3 ou 4-2-3-1, dix joueurs de champ).`);
    }
    res[cle] = v;
  }
  return res;
}

/** Les "4-4-2 / 4-2-3-1" ecrits en dur par l'ancien import ne sont pas des dispositifs : rendus vides (voir features/matchs/systeme.ts). */
function sansFormationInventee<
  T extends { formationDom?: string | null; formationExt?: string | null; dispositifsSaisis?: boolean | null },
>(m: T): T {
  if (estFormationInventee(m)) {
    m.formationDom = null;
    m.formationExt = null;
  }
  return m;
}

@Injectable()
export class MatchsService {
  constructor(
    @InjectRepository(Match) private repo: Repository<Match>,
    @InjectRepository(Composition) private compos: Repository<Composition>,
    @InjectRepository(EvenementMatch) private evts: Repository<EvenementMatch>,
    // Liste de suppression : une feuille importee de nouveau ne ramene pas le nom d'une personne effacee (#103).
    @Optional() private effacements?: EffacementsService,
    @Optional() private journal?: JournalAuditService,
  ) {}

  /** Neutralise les lignes d'une feuille qui designent une personne effacee ; une trace sans nom si quelque chose a ete retire. */
  private async sansPersonnesEffacees<C extends { cote?: string | null }, E extends { equipe?: string | null }>(
    match: { id: string; clubDom: string; clubExt: string },
    compositions: C[] | undefined,
    evenements: E[] | undefined,
  ): Promise<void> {
    if (!this.effacements || (!compositions?.length && !evenements?.length)) return;
    const bilan = await this.effacements.neutraliser(match, compositions as never, evenements as never);
    if (bilan.compositions || bilan.evenements)
      await this.journal?.noter("droits.reimport_neutralise", { cible: `match:${match.id}`, details: { ...bilan } });
  }

  /** Provenance d'une feuille de match : date de l'import et compte importateur. */
  async noterImportFmi(id: string, par: string | null): Promise<void> {
    await this.repo.update(id, { fmiImporteeLe: new Date().toISOString(), fmiImporteePar: par });
  }

  findAll(clubId?: string) {
    const qb = this.repo.createQueryBuilder("m").orderBy("m.journee", "ASC");
    if (clubId) {
      qb.where("m.club_dom = :c OR m.club_ext = :c", { c: clubId });
    }
    return qb.getMany().then((l) => l.map(sansFormationInventee));
  }

  /** Match deja importe pour ce numero de feuille FMI (ou null). */
  findByNumeroFmi(numeroFmi: string) {
    return this.repo.findOne({ where: { numeroFmi } });
  }

  /**
   * Match deja programme (sans feuille) que la feuille FMI `dateFeuille` vient jouer : memes clubs,
   * meme sens, date proche. Permet a l'import de COMPLETER ce match plutot que d'en creer un second
   * (le plan de jeu prepare reste ainsi attache au bon match).
   */
  async trouverProgramme(clubDom: string, clubExt: string, dateFeuille?: string | null) {
    const candidats = await this.repo.find({
      where: STATUTS_PROGRAMMES.map((statut) => ({ clubDom, clubExt, statut, numeroFmi: IsNull() })),
    });
    return choisirProgramme(candidats, dateFeuille);
  }

  async findOne(id: string) {
    const m = await this.repo.findOne({
      where: { id },
      relations: ["compositions", "evenements", "arbitres", "arbitres.arbitre"],
    });
    if (!m) throw new NotFoundException(`Match ${id} introuvable`);
    // tri des evenements par minute
    m.evenements?.sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0) || (a.arret ?? 0) - (b.arret ?? 0));
    return sansFormationInventee(m);
  }

  async create(dto: UpsertMatchDto) {
    const { compositions, evenements, ...rest } = dto;
    // Un match programme identique (memes clubs, meme sens, meme jour) existe deja.
    if (!dto.numeroFmi && dto.date) {
      const existants = await this.repo.find({ where: { clubDom: dto.clubDom, clubExt: dto.clubExt } });
      const identique = programmeIdentique(existants, dto);
      if (identique) {
        if (identique.equipeDomId || identique.equipeExtId) {
          throw new ConflictException(
            "Ce match est déjà programmé à cette date : modifie-le depuis le calendrier plutôt que d'en créer un second.",
          );
        }
        // Reliquat d'une ancienne creation (equipes et saison perdues, donc invisible au calendrier) : on le complete.
        return this.update(identique.id, dto);
      }
    }
    const saisis = dispositifsSaisis(dto);
    const match = await this.repo.save(
      this.repo.create({
        ...rest,
        ...saisis,
        ...(Object.keys(saisis).length ? { dispositifsSaisis: true } : {}),
      } as any) as unknown as Match,
    );
    await this.sansPersonnesEffacees(match, compositions, evenements);
    if (compositions?.length) {
      await this.compos.save(compositions.map((c) => ({ ...c, matchId: match.id })) as any);
    }
    if (evenements?.length) {
      await this.evts.save(evenements.map((e) => ({ ...e, matchId: match.id })) as any);
    }
    return this.findOne(match.id);
  }

  /** `intouchable` : les evenements que l'auteur de la modification ne voit pas ; ils restent quand il en envoie une nouvelle liste. */
  async update(id: string, dto: UpdateMatchDto, intouchable: (e: EvenementMatch) => boolean = () => false) {
    const m = await this.findOne(id);
    const { compositions, evenements, ...rest } = dto;
    const saisis = dispositifsSaisis(dto);
    Object.assign(m, rest, saisis, Object.keys(saisis).length ? { dispositifsSaisis: true } : {});
    await this.repo.save(m);
    await this.sansPersonnesEffacees(m, compositions, evenements);
    if (compositions) {
      await this.compos.delete({ matchId: id });
      await this.compos.save(compositions.map((c) => ({ ...c, matchId: id })) as any);
    }
    if (evenements) {
      const aRemplacer = (m.evenements ?? []).filter((e) => !intouchable(e)).map((e) => e.id);
      if (aRemplacer.length) await this.evts.delete({ id: In(aRemplacer) });
      // Un identifiant recu ne vaut que pour une ligne remplacee ici : il ne doit pas ecraser une ligne cachee ou d'un autre match.
      const connus = new Set(aRemplacer);
      await this.evts.save(evenements.map((e) => ({ ...e, id: connus.has(e.id) ? e.id : undefined, matchId: id })) as any);
    }
    return this.findOne(id);
  }

  async remove(id: string) {
    await this.repo.remove(await this.findOne(id));
    return { ok: true, id };
  }
}
