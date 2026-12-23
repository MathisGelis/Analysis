// src/features/accueil/accueil.service.ts
//
// L'accueil d'un nouveau club : un referent invite sans club importe ses feuilles, y designe SON club, puis les equipes a suivre.
//
// Designer un club ouvre toutes ses donnees privees. D'ou trois conditions : le compte n'a pas encore de club, le club figure sur au moins
// la moitie des feuilles que CE compte a importees, et personne ne l'utilise deja (voir dejaUtilise). Une feuille
// peut etre fausse : le choix ne donne donc jamais acces a une donnee deja saisie, et l'administrateur est prevenu (audit/alertes.ts).

import { ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityTarget, In, IsNull, Not, Repository } from "typeorm";

import { estCompetitionHorsChampionnat } from "@/common/competition";
import { unALaFois } from "@/common/un-a-la-fois";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { ObservationAdversaire } from "@/features/apres-match/observation-adversaire.entity";
import { JournalAuditService } from "@/features/audit/journal-audit.service";
import { Blessure } from "@/features/blessures/blessure.entity";
import { Club } from "@/features/clubs/club.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { equipesSuivies } from "@/features/equipes/equipes-suivies";
import { Exercice } from "@/features/exercices/exercice.entity";
import { PointsFairPlay } from "@/features/fair-play/points-fair-play.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { JoueursService } from "@/features/joueurs/joueurs.service";
import { StatJoueurEquipe } from "@/features/joueurs/stat-joueur-equipe.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { Match } from "@/features/matchs/match.entity";
import { EvenementEquipe, PlanningEquipe } from "@/features/planning-equipe/planning-equipe.entity";
import { SeancePlanifiee } from "@/features/planning-seances/seance-planifiee.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { Tactique } from "@/features/tactiques/tactique.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { ClubAccueilDto, EquipeAccueilDto, EtatAccueilDto } from "./accueil.dto";

/** Les tables rangees par club (`clubId`) et par equipe (`equipeId`) ou un staff ecrit : une seule ligne suffit a dire que le club sert deja. */
export const TABLES_DU_CLUB: EntityTarget<{ clubId: string | null }>[] = [
  Utilisateur as EntityTarget<{ clubId: string | null }>,
  Blessure,
  Exercice,
  NoteJoueurMatch,
  BilanMatch,
  ObservationAdversaire,
  PointsFairPlay,
];
export const TABLES_D_EQUIPE: EntityTarget<{ equipeId: string }>[] = [
  Entrainement,
  Tactique,
  SeancePlanifiee,
  PlanningEquipe,
  EvenementEquipe,
  StatJoueurEquipe,
];
/** Ce que seul un staff ecrit sur la fiche d'un joueur : les feuilles de match ne le donnent jamais. */
const CHAMPS_SAISIS = ["commentaire", "dateNaissance", "tailleCm", "poidsKg", "piedFort"] as const;

type FeuilleMin = Pick<Match, "clubDom" | "clubExt">;

/** Nombre de feuilles par club, et les clubs presents sur au moins la moitie d'entre elles, le plus present d'abord. */
export function clubsProposables(feuilles: readonly FeuilleMin[]): { clubId: string; feuilles: number }[] {
  const compte = new Map<string, number>();
  for (const f of feuilles) for (const id of new Set([f.clubDom, f.clubExt])) compte.set(id, (compte.get(id) ?? 0) + 1);
  return [...compte]
    .map(([clubId, n]) => ({ clubId, feuilles: n }))
    .filter((c) => c.feuilles * 2 >= feuilles.length)
    .sort((a, b) => b.feuilles - a.feuilles);
}

@Injectable()
export class AccueilService {
  /** Deux referents qui designent le meme club au meme instant : le second est refuse. */
  private readonly file = unALaFois();

  constructor(
    @InjectRepository(Utilisateur) private comptes: Repository<Utilisateur>,
    @InjectRepository(Match) private matchs: Repository<Match>,
    @InjectRepository(Club) private clubs: Repository<Club>,
    @InjectRepository(Equipe) private equipes: Repository<Equipe>,
    @InjectRepository(Saison) private saisons: Repository<Saison>,
    @InjectRepository(Joueur) private joueurs: Repository<Joueur>,
    private effectifs: JoueursService,
    private journal: JournalAuditService,
  ) {}

  private exigerReferent(ctx: ContexteAcces) {
    if (!ctx.referent) throw new ForbiddenException("L'accueil est réservé au référent du club.");
  }

  private mesFeuilles(ctx: ContexteAcces) {
    return this.matchs.find({ where: { fmiImporteePar: ctx.compte.id }, select: { id: true, clubDom: true, clubExt: true } });
  }

  async etat(ctx: ContexteAcces): Promise<EtatAccueilDto> {
    this.exigerReferent(ctx);
    const feuilles = await this.mesFeuilles(ctx);
    const proposes = ctx.clubId ? [{ clubId: ctx.clubId, feuilles: 0 }] : clubsProposables(feuilles);
    const fiches = new Map((await this.clubs.find({ where: { id: In(proposes.map((p) => p.clubId)) } })).map((c) => [c.id, c]));
    const clubs = proposes.flatMap((p): ClubAccueilDto[] => {
      const c = fiches.get(p.clubId);
      const n = feuilles.filter((f) => f.clubDom === p.clubId || f.clubExt === p.clubId).length;
      return c ? [{ id: c.id, nom: c.nom, couleur: c.couleur, couleur2: c.couleur2, feuilles: n }] : [];
    });
    return {
      club: ctx.clubId ? (clubs[0] ?? null) : null,
      feuilles: feuilles.length,
      clubs: ctx.clubId ? [] : clubs,
      equipes: ctx.clubId ? await this.mesEquipes(ctx.clubId) : [],
    };
  }

  /** Les equipes de championnat du club, sur sa saison la plus recente qui a des feuilles. */
  private async mesEquipes(clubId: string): Promise<EquipeAccueilDto[]> {
    const [toutes, matchs, saisons, fiches] = await Promise.all([
      this.equipes.find({ where: { clubId } }),
      this.matchs.find({
        where: [
          { clubDom: clubId, statut: "joue" },
          { clubExt: clubId, statut: "joue" },
        ],
        select: { id: true, equipeDomId: true, equipeExtId: true },
      }),
      this.saisons.find(),
      this.joueurs.find({ where: { clubId }, select: { id: true, clubId: true, equipesAttachees: true } }),
    ]);
    const nb = (id: string) => matchs.filter((m) => m.equipeDomId === id || m.equipeExtId === id).length;
    const annee = new Map(saisons.map((s) => [s.id, s.anneeDebut]));
    const jouees = toutes.filter((e) => nb(e.id) > 0 && !estCompetitionHorsChampionnat(e.competitionLibelle));
    const derniere = Math.max(...jouees.map((e) => annee.get(e.saisonId) ?? 0));
    const suivies = equipesSuivies(toutes, fiches);
    return Promise.all(
      jouees
        .filter((e) => (annee.get(e.saisonId) ?? 0) === derniere)
        .sort((a, b) => nb(b.id) - nb(a.id) || a.nom.localeCompare(b.nom, "fr"))
        .map(async (e) => ({
          id: e.id,
          nom: e.nom,
          saison: saisons.find((s) => s.id === e.saisonId)?.nom ?? null,
          feuilles: nb(e.id),
          joueurs: (await this.effectifs.effectif(e.id)).length,
          suivie: suivies.has(e.id),
        })),
    );
  }

  choisirClub(ctx: ContexteAcces, clubId: string): Promise<EtatAccueilDto> {
    this.exigerReferent(ctx);
    return this.file(async () => {
      const compte = await this.comptes.findOneByOrFail({ id: ctx.compte.id });
      if (compte.clubId) throw new ConflictException("Ton club est déjà choisi. Pour en changer, écris à l'administrateur.");
      if (!clubsProposables(await this.mesFeuilles(ctx)).some((c) => c.clubId === clubId))
        throw new ForbiddenException("Ce club n'est pas sur assez de tes feuilles : importe celles de ton club.");
      if (await this.dejaUtilise(clubId))
        throw new ConflictException("Ce club a déjà un espace. Demande un accès à son référent, ou écris à l'administrateur.");
      if (await this.connuParDAutres(ctx, clubId)) {
        await this.journal.noter("compte.club_a_valider", { acteur: ctx.compte, cible: `utilisateur:${compte.id}`, cibleClubId: clubId });
        throw new ConflictException(
          "D'autres personnes ont déjà importé des feuilles de ce club. Par sécurité, l'administrateur doit valider ton choix : contacte-le, puis reviens sur cette page.",
        );
      }
      const r = await this.comptes.update({ id: compte.id, role: "referent", clubId: IsNull() }, { clubId });
      if (!r.affected) throw new ConflictException("Ton club est déjà choisi.");
      await this.journal.noter("compte.club_choisi", {
        acteur: { ...ctx.compte, clubId },
        cible: `utilisateur:${compte.id}`,
        cibleClubId: clubId,
      });
      return this.etat(new ContexteAcces({ ...ctx.compte, clubId }, [], []));
    });
  }

  /**
   * Un compte y est rattache, ou quelqu'un (l'administrateur, un ancien compte) y a deja saisi quelque chose de prive. Une table de donnees
   * de club ou d'equipe ajoutee plus tard doit figurer ici : un test le verifie.
   */
  private async dejaUtilise(clubId: string): Promise<boolean> {
    const em = this.comptes.manager;
    for (const e of TABLES_DU_CLUB) if (await em.getRepository(e).existsBy({ clubId })) return true;
    const equipeIds = (await this.equipes.find({ where: { clubId }, select: { id: true } })).map((e) => e.id);
    if (equipeIds.length) for (const e of TABLES_D_EQUIPE) if (await em.getRepository(e).existsBy({ equipeId: In(equipeIds) })) return true;
    const fiches = await this.joueurs.find({ where: { clubId } });
    return fiches.some(
      (j) => !!j.equipesAttachees?.length || CHAMPS_SAISIS.some((c) => j[c] !== null && j[c] !== undefined && j[c] !== ""),
    );
  }

  /**
   * L'application sait du club autre chose que ce que l'invite a lui-meme depose : un match, un calendrier ou un joueur venu d'ailleurs.
   * Le choix lui ouvrirait des noms, des licences ou des blessures qu'il n'a pas : l'administrateur tranche.
   */
  private async connuParDAutres(ctx: ContexteAcces, clubId: string): Promise<boolean> {
    const matchs = await this.matchs.find({
      where: [{ clubDom: clubId }, { clubExt: clubId }],
      select: { id: true, clubDom: true, fmiImporteePar: true },
    });
    if (matchs.some((m) => m.fmiImporteePar !== ctx.compte.id)) return true;
    if (await this.equipes.existsBy({ clubId, calendrierUrl: Not(IsNull()) })) return true;
    const fiches = await this.joueurs.find({ where: { clubId }, select: { id: true, licence: true, nom: true, prenom: true } });
    // Une ligne de composition designe le joueur par sa licence ; sans licence, par son nom.
    const cle = (x: { licence?: string | null; nom: string; prenom?: string | null }) =>
      x.licence || `${x.nom} ${x.prenom ?? ""}`.toUpperCase();
    const lignes = this.comptes.manager.getRepository(Composition);
    const duClub = (await lignes.find({ where: { matchId: In(matchs.map((m) => m.id)) } })).filter(
      (l) => (l.cote === "dom") === (matchs.find((m) => m.id === l.matchId)?.clubDom === clubId),
    );
    const vus = new Set(duClub.map(cle));
    if (fiches.some((j) => !vus.has(cle(j)))) return true;
    // Les fiches naissent au recalcul, qui peut venir apres : les licences se lisent sur les feuilles.
    const licences = [...new Set(duClub.map((l) => l.licence).filter(Boolean))];
    return lignes.existsBy({ licence: In(licences), matchId: Not(In(matchs.map((m) => m.id))) });
  }

  /** Suivre des equipes : les joueurs de leurs feuilles y sont rattaches. Une equipe deja suivie ne change pas : son staff la gere. */
  async suivre(ctx: ContexteAcces, equipeIds: string[]): Promise<EtatAccueilDto> {
    this.exigerReferent(ctx);
    const demandees = [...new Set(equipeIds)];
    const equipes = await this.equipes.find({ where: { id: In(demandees) } });
    if (equipes.length !== demandees.length || equipes.some((e) => !ctx.gereEquipe(e)))
      throw new ForbiddenException("Une de ces équipes n'est pas de ton club.");
    const duClub = await this.joueurs.find({ where: { clubId: ctx.clubId! }, select: { id: true, clubId: true, equipesAttachees: true } });
    const suivies = equipesSuivies(equipes, duClub);
    for (const e of equipes.filter((x) => !suivies.has(x.id))) {
      const ids = (await this.effectifs.effectif(e.id)).map((j) => j.id as string | undefined).filter((id): id is string => !!id);
      const fiches = await this.joueurs.find({ where: { id: In(ids), clubId: e.clubId } });
      // Liste vide : le staff a detache ce joueur, on n'y revient pas.
      const aRattacher = fiches.filter((j) => !j.equipesAttachees || j.equipesAttachees.length > 0);
      for (const j of aRattacher) await this.joueurs.update(j.id, { equipesAttachees: [...(j.equipesAttachees ?? []), e.id] });
    }
    return this.etat(ctx);
  }
}
