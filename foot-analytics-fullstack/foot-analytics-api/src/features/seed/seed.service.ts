// src/features/seed/seed.service.ts
import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { Blessure } from "@/features/blessures/blessure.entity";
import { Club } from "@/features/clubs/club.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { LigneClassement } from "@/features/classement/ligne-classement.entity";
import { Match } from "@/features/matchs/match.entity";
import { RapportScouting } from "@/features/scouting/rapport-scouting.entity";

import { SEED } from "./seed-data";
import { seedAutomatique, verifierResetAutorise } from "./garde-seed";

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly log = new Logger("Seed");

  constructor(
    private cfg: ConfigService,
    @InjectRepository(Club) private clubs: Repository<Club>,
    @InjectRepository(Equipe) private equipes: Repository<Equipe>,
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    @InjectRepository(Match) private matchs: Repository<Match>,
    @InjectRepository(Composition) private compos: Repository<Composition>,
    @InjectRepository(EvenementMatch) private evts: Repository<EvenementMatch>,
    @InjectRepository(RapportScouting) private rapports: Repository<RapportScouting>,
    @InjectRepository(LigneClassement) private classement: Repository<LigneClassement>,
    @InjectRepository(Entrainement) private entrainements: Repository<Entrainement>,
    @InjectRepository(Blessure) private blessures: Repository<Blessure>,
  ) {}

  async onApplicationBootstrap() {
    if (
      !seedAutomatique({
        DB_TYPE: this.cfg.get<string>("DB_TYPE"),
        AUTO_SEED: this.cfg.get<string>("AUTO_SEED"),
        MODE_DEMO: process.env.MODE_DEMO,
      })
    )
      return;
    const count = await this.clubs.count();
    if (count > 0) {
      this.log.log(`Base deja peuplee (${count} clubs) — seed ignore.`);
      return;
    }
    await this.run();
  }

  /** Vide puis re-remplit toutes les tables avec les donnees de demonstration (fictives). */
  async run() {
    this.log.log("Peuplement de la base avec les donnees de demonstration (fictives)...");

    await this.clubs.save(SEED.clubs as any);
    await this.equipes.save(SEED.equipes as any);
    await this.joueurs.save(SEED.joueurs as any);

    for (const m of SEED.matchs as any[]) {
      const { compositions, evenements, ...match } = m;
      await this.matchs.save(match);
      if (compositions?.length) {
        await this.compos.save(compositions.map((c: any) => ({ ...c, matchId: m.id })));
      }
      if (evenements?.length) {
        await this.evts.save(evenements.map((e: any) => ({ ...e, matchId: m.id })));
      }
    }

    await this.rapports.save(SEED.rapports as any);
    await this.classement.save(SEED.classement as any);
    await this.entrainements.save(SEED.entrainements as any);
    // Une blessure appartient au club qui l'a saisie : ici, le club du joueur.
    const clubDuJoueur = new Map((SEED.joueurs as { id: string; clubId?: string | null }[]).map((j) => [j.id, j.clubId ?? null]));
    await this.blessures.save((SEED.blessures as any[]).map((b) => ({ ...b, clubId: clubDuJoueur.get(b.joueurId) ?? null })));

    this.log.log(`Seed termine : ${SEED.clubs.length} clubs, ` + `${SEED.joueurs.length} joueurs, ${SEED.matchs.length} matchs.`);
  }

  /** Reinitialise completement (utilise par l'endpoint admin /seed/reset). */
  async reset() {
    verifierResetAutorise({ DB_TYPE: this.cfg.get<string>("DB_TYPE"), SEED_FORCE: this.cfg.get<string>("SEED_FORCE") });
    await this.evts.clear();
    await this.compos.clear();
    await this.matchs.clear();
    await this.blessures.clear();
    await this.entrainements.clear();
    await this.classement.clear();
    await this.rapports.clear();
    await this.joueurs.clear();
    await this.equipes.clear();
    await this.clubs.clear();
    await this.run();
    return { ok: true };
  }
}
