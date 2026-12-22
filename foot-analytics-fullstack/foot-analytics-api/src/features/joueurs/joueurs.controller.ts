// src/features/joueurs/joueurs.controller.ts

import { ApiBadRequestResponse, ApiBody, ApiCreatedResponse, ApiOkResponse } from "@nestjs/swagger";
import { ResultatLibreDto, StatEquipeReponseDto, SuppressionDto } from "@/openapi/reponses.dto";
import { Joueur } from "@/features/joueurs/joueur.entity";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseInterceptors,
} from "@nestjs/common";

import { CorpsStrict } from "@/common/corps-strict.interceptor";
import { Acces } from "@/features/acces/acces.decorator";
import { AccesService } from "@/features/acces/acces.service";
import { ContexteAcces } from "@/features/acces/contexte-acces";
import { JournalAuditService } from "@/features/audit/journal-audit.service";

import {
  CreateJoueurDansEquipeDto,
  CreateJoueurDto,
  RechercheAvanceeDto,
  RechercheDto,
  StatEquipeDto,
  UpdateJoueurDto,
} from "./joueurs.dto";
import { JoueursService } from "./joueurs.service";
import { MineursService } from "@/features/acces/mineurs.service";
import { estJoueurProtege } from "@/features/acces/mineurs";

@Controller("joueurs")
export class JoueursController {
  constructor(
    private svc: JoueursService,
    private acces: AccesService,
    private journal: JournalAuditService,
    private mineurs: MineursService,
  ) {}

  /** Masque une liste de joueurs : la portee des equipes gerees est calculee une seule fois pour toute la liste. */
  private async masquer<T extends { id?: string | null; clubId?: string | null }>(ctx: ContexteAcces, joueurs: T[]): Promise<T[]> {
    const ids = await this.acces.idsJoueursDeMesEquipes(ctx);
    return joueurs.map((j) => ctx.masquerPrive(j, ids));
  }

  private async masquerUn<T extends { id?: string | null; clubId?: string | null }>(ctx: ContexteAcces, joueur: T): Promise<T> {
    return ctx.masquerPrive(joueur, await this.acces.idsJoueursDeMesEquipes(ctx));
  }

  // Les fiches de joueurs sont des donnees de championnat (scouting) : lisibles par tous. Ce que le staff d'un club a saisi
  // ou calcule en prive (commentaire, fatigue, morphologie...) n'est montre que pour les joueurs de SON club.
  // Anti-extraction : un club a la fois (la base entiere d'un coup est reservee a l'administrateur).
  @Get()
  async list(@Acces() ctx: ContexteAcces, @Query("clubId") clubId?: string, @Query("poste") poste?: string) {
    if (!clubId && !ctx.admin) throw new BadRequestException("Précise le club (clubId).");
    return await this.masquer(ctx, await this.svc.findAll(clubId, poste));
  }

  /** GET /joueurs/effectif?equipeId=... : effectif d'une equipe avec
   *  stats filtrees sur ses propres matchs (matchs, buts, cartons...)
   *  et fatigue globale. */
  @ApiOkResponse({ type: [ResultatLibreDto] })
  @Get("effectif")
  async effectif(@Acces() ctx: ContexteAcces, @Query("equipeId") equipeId: string) {
    await this.acces.equipe(ctx, equipeId);
    return await this.masquer(ctx, await this.svc.effectif(equipeId));
  }

  // Stats joueurs du championnat (= meme saison + competition + poule
  // que l'equipe donnee). Ne renvoie QUE les joueurs ayant joue au
  // moins 1 match du championnat, avec leurs stats restreintes a ces
  // matchs (vs stats globales toutes saisons confondues).
  @ApiOkResponse({ type: [ResultatLibreDto] })
  @Get("championnat")
  async championnat(@Acces() ctx: ContexteAcces, @Query("equipeId") equipeId: string) {
    await this.acces.equipe(ctx, equipeId);
    return await this.masquer(ctx, await this.svc.championnat(equipeId));
  }

  // Recherche libre par nom (modal d'ajout de joueur, recherche globale). En POST : le nom cherche ne doit pas
  // apparaitre dans une URL (journaux des serveurs et des proxys). Par numero de licence : seulement dans mon club.
  @ApiOkResponse({ type: [ResultatLibreDto] })
  @Post("recherche")
  @HttpCode(200)
  async search(@Acces() ctx: ContexteAcces, @Body() dto: RechercheDto) {
    const trouves = await this.svc.search(dto.q ?? "", 20, { licencesDuClub: ctx.admin ? undefined : ctx.clubId });
    // Un joueur de moins de 15 ans d'un autre club ne se trouve pas par son nom : le resultat revelerait son nom de famille.
    const inst = ctx.admin ? null : await this.mineurs.instantane();
    const maintenant = new Date();
    const visibles = inst
      ? trouves.filter((j) => ctx.gereClub(j.clubId) || !estJoueurProtege(j as unknown as Record<string, unknown>, inst, maintenant))
      : trouves;
    return await this.masquer(ctx, visibles);
  }

  /** Valeurs du formulaire de recherche avancee : saisons ouvertes au compte, niveaux (categorie, division) de chacune. */
  @ApiOkResponse({ type: ResultatLibreDto })
  @Get("recherche-avancee/options")
  optionsRecherche(@Acces() ctx: ContexteAcces) {
    return this.svc.optionsRecherche((s) => ctx.voitSaison(s));
  }

  // Recherche avancee par criteres (voir recherche-avancee.ts) : donnees de championnat seulement (feuilles de match,
  // postes), jamais au-dela des saisons ouvertes au compte. Au plus 100 joueurs ; chaque recherche est tracee (criteres et
  // nombre de resultats), des recherches en serie levent une alerte.
  @ApiOkResponse({ type: ResultatLibreDto })
  @Post("recherche-avancee")
  @HttpCode(200)
  async rechercheAvancee(@Acces() ctx: ContexteAcces, @Body() dto: RechercheAvanceeDto) {
    if (!ctx.voitSaison(dto.saisonId) || (dto.situationSaisonId && !ctx.voitSaison(dto.situationSaisonId))) {
      throw new NotFoundException("Saison introuvable");
    }
    const brut = await this.svc.rechercheAvancee(dto);
    // Les joueurs de moins de 15 ans des autres clubs ne sont pas des cibles de recherche (voir acces/mineurs.ts).
    const inst = ctx.admin ? null : await this.mineurs.instantane();
    const protege = (x: (typeof brut.resultats)[number]) =>
      !!inst && !ctx.gereClub(x.periode.clubId) && (inst.ids.has(x.joueurId) || x.periode.equipes.some((e) => inst.equipes.has(e.id)));
    const retires = brut.resultats.filter(protege).length;
    const r = retires ? { ...brut, total: Math.max(0, brut.total - retires), resultats: brut.resultats.filter((x) => !protege(x)) } : brut;
    await this.journal.noter("joueur.recherche_avancee", {
      acteur: ctx.compte,
      cibleClubId: dto.clubId ?? null,
      details: {
        saisonId: dto.saisonId,
        categorie: dto.categorie ?? null,
        division: dto.division ?? null,
        postes: dto.postes ?? null,
        minMatchs: dto.minMatchs ?? null,
        situationSaisonId: dto.situationSaisonId ?? null,
        situation: dto.situation ?? null,
        resultats: r.total,
      },
    });
    return r;
  }

  /** Trace un rattachement ou detachement : identifiants techniques seulement. */
  private tracerRattachement(ctx: ContexteAcces, action: string, joueurId: string, equipeId: string) {
    return this.journal.noter(action, {
      acteur: ctx.compte,
      cible: `joueur:${joueurId}`,
      cibleClubId: ctx.clubId,
      details: { equipeId },
    });
  }

  // Attache un joueur existant a une equipe (de mon perimetre).
  @Post("equipe/:equipeId/attach/:joueurId")
  async attach(@Acces() ctx: ContexteAcces, @Param("equipeId") equipeId: string, @Param("joueurId") joueurId: string) {
    await this.acces.equipeGeree(ctx, equipeId);
    await this.acces.joueurRattachable(ctx, joueurId);
    const r = await this.svc.attachEquipe(joueurId, equipeId, { admin: ctx.admin });
    await this.tracerRattachement(ctx, "joueur.rattachement_equipe", joueurId, equipeId);
    return this.masquerUn(ctx, r);
  }

  // Detache un joueur d'une equipe (le joueur reste en base).
  @Delete("equipe/:equipeId/attach/:joueurId")
  async detach(@Acces() ctx: ContexteAcces, @Param("equipeId") equipeId: string, @Param("joueurId") joueurId: string) {
    await this.acces.equipeGeree(ctx, equipeId);
    await this.acces.joueurRattachable(ctx, joueurId);
    const r = await this.svc.detachEquipe(joueurId, equipeId);
    await this.tracerRattachement(ctx, "joueur.detachement_equipe", joueurId, equipeId);
    return this.masquerUn(ctx, r);
  }

  // Cree un nouveau joueur ET l'attache a l'equipe : il est toujours du club de l'equipe.
  @ApiCreatedResponse({ type: Joueur })
  @ApiBody({ type: CreateJoueurDansEquipeDto })
  @ApiBadRequestResponse({ description: "Champ inconnu (dont id) ou invalide, ou nom manquant." })
  @UseInterceptors(CorpsStrict(CreateJoueurDansEquipeDto))
  @Post("equipe/:equipeId/create")
  async createDansEquipe(@Acces() ctx: ContexteAcces, @Param("equipeId") equipeId: string, @Body() body: CreateJoueurDansEquipeDto) {
    const equipe = await this.acces.equipeGeree(ctx, equipeId);
    return this.masquerUn(ctx, await this.svc.createDansEquipe(equipeId, ctx.admin ? body : { ...body, clubId: equipe.clubId }));
  }

  // La fiche d'un joueur d'un autre club est tracee (journal d'audit) : des consultations en serie levent une alerte.
  @Get(":id")
  async get(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    const j = await this.svc.findOne(id);
    if (j && !ctx.gereClub(j.clubId)) {
      await this.journal.noter("joueur.consultation_autre_club", {
        acteur: ctx.compte,
        cible: `joueur:${j.id}`,
        cibleClubId: j.clubId ?? null,
      });
    }
    return this.masquerUn(ctx, j);
  }

  /** GET /joueurs/:id/numeros : { "6": 3, "8": 5 } repartition des
   *  numeros de maillot portes par ce joueur sur ses matchs. */
  @ApiOkResponse({ type: ResultatLibreDto })
  @Get(":id/numeros")
  numeros(@Param("id") id: string) {
    return this.svc.numerosFreq(id);
  }

  /** GET /joueurs/:id/matchs?saisonId=&limite= : derniers matchs joues, avec
   *  la feuille personnelle du joueur (titulaire, minutes, buts, cartons). Jamais un match d'une saison fermee. */
  @ApiOkResponse({ type: [ResultatLibreDto] })
  @Get(":id/matchs")
  async matchs(
    @Acces() ctx: ContexteAcces,
    @Param("id") id: string,
    @Query("saisonId") saisonId?: string,
    @Query("limite") limite?: string,
  ) {
    if (saisonId && !ctx.voitSaison(saisonId)) return [];
    const lignes = await this.svc.matchsJoues(id, saisonId || undefined, limite ? Math.min(50, Math.max(1, parseInt(limite, 10) || 8)) : 8);
    return ctx.saisonsRestreintes ? lignes.filter((l: { date: string | null }) => ctx.voitDate(l.date)) : lignes;
  }

  /** PUT /joueurs/:id/stats-equipe/:equipeId : buts / passes saisis a la main
   *  pour CETTE equipe (donc cette saison) ; null efface la saisie. */
  @ApiOkResponse({ type: StatEquipeReponseDto })
  @Put(":id/stats-equipe/:equipeId")
  async definirStatEquipe(
    @Acces() ctx: ContexteAcces,
    @Param("id") id: string,
    @Param("equipeId") equipeId: string,
    @Body() dto: StatEquipeDto,
  ) {
    await this.acces.equipeGeree(ctx, equipeId);
    await this.acces.joueurRattachable(ctx, id);
    return this.svc.definirStatEquipe(id, equipeId, dto, { admin: ctx.admin });
  }

  /** GET /joueurs/:id/historique : parcours du joueur par saison
   *  (saisons / equipes / clubs ou il a evolue). Les saisons fermees au compte n'y figurent pas. */
  @ApiOkResponse({ type: [ResultatLibreDto] })
  @Get(":id/historique")
  async historique(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    const saisons = ctx.filtrerSaison(await this.svc.historique(id), (h: { saisonId: string | null }) => h.saisonId);
    // Les totaux d'une saison n'ont pas de clubId (le filtre de visibilite ne les reconnait pas) : la note indicative, evaluation
    // calculee par l'app, n'y reste que si TOUTES les lignes de la saison sont d'un club que le compte gere.
    return saisons.map((s: { totaux: { noteMoyenne: number | null }; lignes: { clubId?: string | null }[] }) =>
      ctx.admin || s.lignes.every((l) => ctx.gereClub(l.clubId)) ? s : { ...s, totaux: { ...s.totaux, noteMoyenne: null } },
    );
  }

  @Post()
  async create(@Acces() ctx: ContexteAcces, @Body() dto: CreateJoueurDto) {
    // Un compte non admin ne cree des joueurs que pour son club.
    this.acces.exigerClub(ctx, dto.clubId);
    return this.masquerUn(ctx, await this.svc.create(dto));
  }

  @Patch(":id")
  async update(@Acces() ctx: ContexteAcces, @Param("id") id: string, @Body() dto: UpdateJoueurDto) {
    // 403 autre club ; 404 joueur d'une equipe hors de mon perimetre (comme le rattachement) ; sans equipe : modifiable.
    await this.acces.joueurRattachable(ctx, id);
    if (dto.clubId !== undefined) this.acces.exigerClub(ctx, dto.clubId); // pas de transfert vers un autre club
    return this.masquerUn(ctx, await this.svc.update(id, dto));
  }

  @ApiOkResponse({ type: SuppressionDto })
  @Delete(":id")
  async remove(@Acces() ctx: ContexteAcces, @Param("id") id: string) {
    await this.acces.joueurDuClub(ctx, id);
    return this.svc.remove(id);
  }
}
