// src/features/joueurs/joueurs.service.ts

import { randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { estMatchJoue } from "@/features/matchs/match-joue";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";

import { Composition } from "@/features/matchs/composition.entity";
import { Club } from "@/features/clubs/club.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { NumeroPorte, posteDepuisMatchs } from "@/features/matchs/numeros-postes";
import { Match } from "@/features/matchs/match.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { equipeDuCote, isEquipeSurCote } from "@/features/matchs/matching-cote";
import { normaliser } from "@/common/fuzzy";
import { minutesJouees } from "@/features/matchs/minutes";
import { cumuler, statsDuMatch, STATS_MATCH_VIDES, StatsMatch } from "@/features/matchs/stats-match";
import { parseDateFlexible, trierChronologiquement } from "@/common/dates";

import { chercherParLicence, chercherParNom, IndexJoueurs } from "./index-recherche";
import { Joueur } from "./joueur.entity";
import { StatJoueurEquipe } from "./stat-joueur-equipe.entity";
import { CreateJoueurDto, CreateJoueurDansEquipeDto, RechercheAvanceeDto, StatEquipeDto, UpdateJoueurDto } from "./joueurs.dto";
import { noteIndicative } from "./indicateurs";
import {
  Apparition,
  apparitionsDesEquipes,
  changementDeClub,
  derniereApparition,
  derniereSaison,
  saisonCourte,
  SaisonRef,
  statutMutationDeduit,
  statutSaisi,
} from "./parcours-joueur";
import { dernierMatchJoue, expulseDansLeMatch } from "@/features/matchs/suspensions";
import { saisonActuelle } from "@/features/acces/contexte-acces";

import {
  CriteresRecherche,
  EquipeRef,
  EvenementFeuille,
  LigneFeuille,
  rechercherJoueurs,
  ResultatRecherche,
  StatutSituation,
} from "./recherche-avancee";

/** Score minimal (0-1) pour qu'un joueur apparaisse dans la recherche. */
const SEUIL_RECHERCHE = 0.6;

/** Resultat de recherche : la fiche, avec son club le plus recent et sa derniere saison connue. */
export type JoueurRecherche = Omit<Joueur, "rafraichirFatigue"> & {
  derniereSaison: { id: string; nom: string; court: string; enCours: boolean } | null;
  /** L'equipe (categorie, ex. "U18") de sa derniere apparition, si connue : un joueur d'une autre equipe du club. */
  derniereEquipe: { id: string; nom: string; categorie: string | null } | null;
};

@Injectable()
export class JoueursService {
  private readonly log = new Logger(JoueursService.name);
  /** Les noms de tous les joueurs, deja normalises, pour la barre de recherche (voir index-recherche.ts). */
  private readonly indexNoms = new IndexJoueurs();

  constructor(
    @InjectRepository(Joueur) private repo: Repository<Joueur>,
    @InjectRepository(Composition) private compos: Repository<Composition>,
    @InjectRepository(Match) private matchsRepo: Repository<Match>,
    @InjectRepository(EvenementMatch) private evtsRepo: Repository<EvenementMatch>,
    @InjectRepository(Equipe) private equipesRepo: Repository<Equipe>,
    @InjectRepository(Saison) private saisonsRepo: Repository<Saison>,
    @InjectRepository(StatJoueurEquipe) private statsEquipeRepo: Repository<StatJoueurEquipe>,
    @InjectRepository(Club) private clubsRepo: Repository<Club>,
  ) {}

  findAll(clubId?: string, poste?: string) {
    const where: any = {};
    if (clubId) where.clubId = clubId;
    if (poste) where.poste = poste;
    return this.repo.find({ where, order: { matchs: "DESC" } });
  }

  /**
   * Effectif d'une equipe specifique (ex. Seniors D2 saison 2025-2026).
   *
   * Selectionne les joueurs ayant **au moins une composition** dans les
   * matchs de cette equipe. Les stats `matchs`, `buts`, `cartonsJaunes`...
   * affichees sont calculees UNIQUEMENT sur les matchs de cette equipe
   * (donc Marcon avec 1 match en U20 et 3 en Seniors apparait dans les
   * deux effectifs avec respectivement 1 et 3 matchs).
   *
   * Le `scoreFatigue` reste celui calcule globalement (toutes equipes
   * confondues) car la fatigue se mesure sur la charge physique recente
   * du joueur (entrainements + matchs), peu importe la categorie.
   */
  async effectif(equipeId: string): Promise<any[]> {
    const equipe = await this.equipesRepo.findOne({ where: { id: equipeId } });
    if (!equipe) throw new NotFoundException(`Équipe ${equipeId} introuvable`);

    // Determine si l'equipe appartient a la saison active.
    // - Si OUI : on affiche la fatigue globale du joueur (elle evolue en
    //   temps reel des qu'il joue ou s'entraine ailleurs).
    // - Si NON (saison passee ou future) : on n'affiche PAS la fatigue,
    //   car elle est par definition une mesure du moment present.
    const saisonActive = await this.saisonsRepo.findOne({ where: { actif: true } });
    const equipeDansSaisonActive = !!saisonActive && equipe.saisonId === saisonActive.id;

    // Matchs ou cette equipe est impliquee (cote dom ou ext).
    const matchs = await this.matchsRepo.find({
      where: [{ equipeDomId: equipeId }, { equipeExtId: equipeId }],
    });
    const matchIds = matchs.map((m) => m.id);
    const matchById = new Map(matchs.map((m) => [m.id, m]));

    // Compos relatives a cette equipe : il faut filtrer par cote dom/ext
    // selon le club de l'equipe pour chaque match. Si pas de match,
    // on saute cette partie (les joueurs attaches manuellement seront
    // ajoutes plus bas).
    const compos =
      matchIds.length > 0 ? await this.compos.createQueryBuilder("c").where("c.match_id IN (:...ids)", { ids: matchIds }).getMany() : [];
    const composPourEquipe = compos.filter((c) => {
      const m = matchById.get(c.matchId);
      return !!m && isEquipeSurCote(m, equipe, c.cote);
    });

    // Fiches joueur (referentiel pour recuperer poste, fatigue, statut...) : celles du club, PLUS toute
    // fiche portant la licence d'un joueur de la feuille. Une fiche suit le joueur : s'il vient de
    // changer de club, elle peut encore porter l'ancien et ne serait pas retrouvee par le club seul
    // (id nul : le joueur ne pouvait plus etre selectionne dans les seances).
    const licences = [...new Set(composPourEquipe.map((c) => c.licence).filter((l): l is string => !!l))];
    const [joueursClub, joueursParLicence] = await Promise.all([
      this.repo.find({ where: { clubId: equipe.clubId } }),
      licences.length ? this.repo.find({ where: { licence: In(licences) } }) : Promise.resolve([] as Joueur[]),
    ]);
    const joueursParNomCle = new Map<string, Joueur>();
    const cleNom = (nom: string, prenom?: string | null) => `${(nom ?? "").toLowerCase().trim()}|${(prenom ?? "").toLowerCase().trim()}`;
    for (const j of joueursClub) {
      joueursParNomCle.set(cleNom(j.nom, j.prenom), j);
    }
    const ficheParLicence = new Map(joueursParLicence.map((j) => [j.licence, j]));

    // Evenements des matchs : minutes (remplacements), buts, passes, cartons.
    const evtsAll =
      matchIds.length > 0 ? await this.evtsRepo.createQueryBuilder("e").where("e.match_id IN (:...ids)", { ids: matchIds }).getMany() : [];
    const evtsByMatch = new Map<string, EvenementMatch[]>();
    for (const e of evtsAll) {
      const arr = evtsByMatch.get(e.matchId) ?? [];
      arr.push(e);
      evtsByMatch.set(e.matchId, arr);
    }
    // Agrege par joueur : matchs joues (titu OU remplacant), buts, passes,
    // cartons DANS LE CADRE de cette equipe (donc de sa saison).
    type Acc = {
      joueur: Joueur | null;
      nom: string;
      prenom?: string;
      licence?: string;
      matchs: number;
      titularisations: number;
      minutes: number;
      stats: StatsMatch;
      numeros: Record<number, number>;
    };
    const acc = new Map<string, Acc>();
    for (const c of composPourEquipe) {
      const key = cleNom(c.nom, c.prenom);
      let a = acc.get(key);
      if (!a) {
        a = {
          joueur: (c.licence ? ficheParLicence.get(c.licence) : undefined) ?? joueursParNomCle.get(key) ?? null,
          nom: c.nom,
          prenom: c.prenom ?? undefined,
          licence: c.licence ?? undefined,
          matchs: 0,
          titularisations: 0,
          minutes: 0,
          stats: { ...STATS_MATCH_VIDES },
          numeros: {},
        };
        acc.set(key, a);
      }
      const evtsDuMatch = evtsByMatch.get(c.matchId) ?? [];
      // Un carton recu depuis le banc compte, meme sans entrer en jeu.
      a.stats = cumuler(a.stats, statsDuMatch(c, evtsDuMatch));
      // Matchs / minutes : titulaires ET remplacants effectivement entres en
      // jeu. Les remplacants restes sur le banc n'ont pas joue.
      const minutesCeMatch = minutesJouees(c, evtsDuMatch);
      if (!c.titulaire && minutesCeMatch === 0) continue;
      a.matchs++;
      if (c.titulaire) a.titularisations++;
      a.minutes += minutesCeMatch;
      if (typeof c.numero === "number" && c.numero > 0) {
        a.numeros[c.numero] = (a.numeros[c.numero] ?? 0) + 1;
      }
    }

    // Buts / passes saisis a la main pour CETTE equipe : ils priment sur le
    // calcul depuis les feuilles (qui n'ont pas toujours les buteurs).
    const saisies = await this.saisiesEquipe(equipeId);

    // Suspendus pour le prochain match : expulses (rouge, second jaune) au DERNIER match joue de l'equipe.
    const dernier = dernierMatchJoue(matchs);
    const suspendus = new Set<string>();
    for (const c of composPourEquipe) {
      if (c.matchId === dernier?.id && expulseDansLeMatch(c, evtsByMatch.get(c.matchId) ?? [])) suspendus.add(cleNom(c.nom, c.prenom));
    }

    // Resultat : on prend le joueur global si dispo, sinon on bricole.
    const rows = [...acc.values()]
      .map((a) => {
        const saisie = a.joueur ? saisies.get(a.joueur.id) : undefined;
        // Numeros portes DANS CETTE equipe : le numero favori et les "postes
        // joues" d'un joueur n'ont pas le meme sens en Seniors et en U20.
        const numeros = Object.entries(a.numeros).sort((x, y) => y[1] - x[1]);
        return {
          id: a.joueur?.id ?? null,
          nom: a.nom,
          prenom: a.prenom,
          licence: a.licence,
          poste: a.joueur?.poste ?? null,
          numeroFavori: numeros.length ? +numeros[0][0] : (a.joueur?.numeroFavori ?? null),
          statut: a.joueur?.statutMutation ?? null,
          statutMutation: a.joueur?.statutMutation ?? null,
          scoreFatigue: equipeDansSaisonActive ? (a.joueur?.scoreFatigue ?? null) : null,
          fatigueDetail: equipeDansSaisonActive ? (a.joueur?.fatigueDetail ?? null) : null,
          acwr: equipeDansSaisonActive ? (a.joueur?.acwr ?? null) : null,
          chargeAcute7j: equipeDansSaisonActive ? (a.joueur?.chargeAcute7j ?? null) : null,
          chargeChronic28j: equipeDansSaisonActive ? (a.joueur?.chargeChronic28j ?? null) : null,
          // Stats specifiques a CETTE equipe :
          matchs: a.matchs,
          titularisations: a.titularisations,
          minutes: a.minutes,
          buts: saisie?.buts ?? a.stats.buts,
          passesDecisives: saisie?.passesDecisives ?? a.stats.passesDecisives,
          cartonsJaunes: a.stats.cartonsJaunes,
          cartonsRouges: a.stats.cartonsRouges,
          /** Expulse au dernier match : suspendu au moins un match. */
          suspendu: suspendus.has(cleNom(a.nom, a.prenom)),
          noteMoyenne: a.matchs > 0 ? noteIndicative(a.matchs, a.stats.cartonsRouges) : null,
          postes: numeros.length ? numeros.map(([n, k]) => `${n} (${k})`).join(" / ") : null,
          typeDiscipline: a.joueur?.typeDiscipline ?? null,
          tailleCm: a.joueur?.tailleCm ?? null,
          poidsKg: a.joueur?.poidsKg ?? null,
          piedFort: a.joueur?.piedFort ?? null,
          blessuresAnt: a.joueur?.blessuresAnt ?? null,
          clubId: equipe.clubId,
          equipeId,
          equipeNom: equipe.nom,
        };
      })
      .sort((a, b) => b.matchs - a.matchs);

    // -- Joueurs attaches manuellement (en plus de ceux ayant joue) --
    // Permet de constituer l'effectif d'une saison future quand aucun
    // match n'a encore ete joue (cas du switch saison 2026-2027).
    // Ces joueurs ont des stats a 0 (rien joue), mais sont visibles
    // dans la liste.
    const rowJoueurIds = new Set(rows.map((r) => r.id).filter(Boolean));
    const attaches = await this.repo
      .createQueryBuilder("j")
      .where("j.equipesAttachees LIKE :pat", { pat: `%${equipeId}%` })
      .getMany();
    const rowsAttaches = attaches
      .filter((j) => !rowJoueurIds.has(j.id))
      // Verifie strictement que l'id est dans la liste (LIKE peut matcher
      // une sous-chaine, ex. id1=abc1 et id2=abc12).
      .filter((j) => (j.equipesAttachees ?? []).includes(equipeId))
      .map((j) => ({
        id: j.id,
        nom: j.nom,
        prenom: j.prenom,
        licence: j.licence,
        dateNaissance: j.dateNaissance,
        poste: j.poste,
        postes: j.poste ? `${j.poste} (0)` : null,
        numeroFavori: j.numeroFavori,
        statutMutation: j.statutMutation,
        scoreFatigue: equipeDansSaisonActive ? j.scoreFatigue : null,
        fatigueDetail: equipeDansSaisonActive ? j.fatigueDetail : null,
        acwr: equipeDansSaisonActive ? j.acwr : null,
        chargeAcute7j: equipeDansSaisonActive ? j.chargeAcute7j : null,
        chargeChronic28j: equipeDansSaisonActive ? j.chargeChronic28j : null,
        noteMoyenne: null,
        matchs: 0,
        titularisations: 0,
        minutes: 0,
        buts: saisies.get(j.id)?.buts ?? 0,
        passesDecisives: saisies.get(j.id)?.passesDecisives ?? 0,
        cartonsJaunes: 0,
        cartonsRouges: 0,
        suspendu: false,
        typeDiscipline: j.typeDiscipline ?? null,
        tailleCm: j.tailleCm,
        poidsKg: j.poidsKg,
        piedFort: j.piedFort,
        blessuresAnt: j.blessuresAnt ?? null,
        clubId: j.clubId ?? equipe!.clubId,
        equipeId,
        equipeNom: equipe!.nom,
      }));
    this.log.debug(
      `[effectif] equipe=${equipe.nom} (${equipeId}) : ${rows.length} via matchs + ${rowsAttaches.length} attaches manuels = ${rows.length + rowsAttaches.length} total`,
    );
    return [...rows, ...rowsAttaches];
  }

  /**
   * Retourne les joueurs ayant joue au moins 1 match du championnat
   * (= meme saison + meme competitionLibelle + meme poule que
   * l'equipe donnee), avec leurs stats agrégées sur ces matchs UNIQUEMENT.
   *
   * Sert au sous-onglet "Stats joueurs" du classement : seuls les
   * joueurs effectivement engages dans la poule apparaissent, et leurs
   * stats refletent leur saison dans CETTE competition (pas un total
   * toutes equipes / toutes saisons confondu).
   */
  async championnat(equipeId: string): Promise<any[]> {
    const equipe = await this.equipesRepo.findOne({ where: { id: equipeId } });
    if (!equipe) throw new NotFoundException(`Équipe ${equipeId} introuvable`);

    // Equipes du meme championnat (saison + competition + poule).
    const equipesChamp = await this.equipesRepo.find({
      where: {
        saisonId: equipe.saisonId,
        competitionLibelle: equipe.competitionLibelle,
        poule: equipe.poule,
      },
    });
    if (equipesChamp.length === 0) return [];
    const equipeIds = new Set(equipesChamp.map((e) => e.id));

    // Matchs ou au moins une de ces equipes joue.
    const matchs = await this.matchsRepo.find({
      where: [...[...equipeIds].map((id) => ({ equipeDomId: id })), ...[...equipeIds].map((id) => ({ equipeExtId: id }))],
    });
    if (matchs.length === 0) return [];
    const matchById = new Map(matchs.map((m) => [m.id, m]));
    const matchIds = matchs.map((m) => m.id);

    // Compositions de ces matchs.
    const compos =
      matchIds.length === 0 ? [] : await this.compos.createQueryBuilder("c").where("c.match_id IN (:...ids)", { ids: matchIds }).getMany();
    const evts =
      matchIds.length === 0
        ? []
        : await this.evtsRepo.createQueryBuilder("e").where("e.match_id IN (:...ids)", { ids: matchIds }).getMany();
    const evtsByMatch = new Map<string, EvenementMatch[]>();
    for (const e of evts) {
      const arr = evtsByMatch.get(e.matchId) ?? [];
      arr.push(e);
      evtsByMatch.set(e.matchId, arr);
    }
    // Agreg par joueur (cle = licence si dispo, sinon nom+prenom).
    type Acc = {
      licence: string | null;
      nom: string;
      prenom: string | null;
      clubId: string;
      equipeId: string;
      matchs: number;
      titularisations: number;
      minutes: number;
      stats: StatsMatch;
    };
    const accByKey = new Map<string, Acc>();
    const keyOf = (lic: string | null, nom: string, prenom: string | null) => (lic ? `lic:${lic}` : `name:${nom}|${prenom ?? ""}`);

    // Dans l'ordre des dates : un joueur passe d'un club a l'autre du meme championnat est range dans le plus
    // recent (le dernier lu), et non dans celui que la base rend en premier (ordre propre a chaque moteur).
    const rang = new Map(trierChronologiquement(matchs).map((m, i) => [m.id, i]));
    compos.sort((a, b) => (rang.get(a.matchId) ?? 0) - (rang.get(b.matchId) ?? 0));
    for (const c of compos) {
      const m = matchById.get(c.matchId);
      if (!m) continue;
      const { clubId, equipeId: equipeIdComp } = equipeDuCote(m, c.cote);
      // Filtre defensif : ignore les compositions cote oppose si l'equipe
      // n'appartient pas au championnat (ex: match coupe contre une
      // equipe d'une autre poule).
      if (!equipeIdComp || !equipeIds.has(equipeIdComp)) continue;
      const evtsDuMatch = evtsByMatch.get(m.id) ?? [];
      const minutes = minutesJouees(c, evtsDuMatch);
      const k = keyOf(c.licence, c.nom, c.prenom);
      let a = accByKey.get(k);
      if (!a) {
        a = {
          licence: c.licence,
          nom: c.nom,
          prenom: c.prenom,
          clubId,
          equipeId: equipeIdComp,
          matchs: 0,
          titularisations: 0,
          minutes: 0,
          stats: { ...STATS_MATCH_VIDES },
        };
        accByKey.set(k, a);
      }
      a.clubId = clubId;
      a.equipeId = equipeIdComp;
      a.stats = cumuler(a.stats, statsDuMatch(c, evtsDuMatch));
      // Skip remplacant non entre en jeu (coherent avec effectif()).
      if (!c.titulaire && minutes === 0) continue;
      a.matchs++;
      a.minutes += minutes;
      if (c.titulaire) a.titularisations++;
    }

    // Reconciliation avec les Joueur en base pour recuperer poste, numero,
    // etc. Match par licence en priorite, sinon par nom. Le perimetre est le
    // club des joueurs du championnat, pas toute la base.
    const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().trim();
    const clubIds = [...new Set([...accByKey.values()].map((a) => a.clubId))];
    // ... et les fiches portant la licence d'un joueur du championnat, meme rattachees a un autre club
    // aujourd'hui (joueur arrive depuis : il jouait ici la saison consideree).
    const licencesChamp = [...new Set([...accByKey.values()].map((a) => a.licence).filter((l): l is string => !!l))];
    const joueursTous =
      clubIds.length === 0
        ? []
        : await this.repo
            .createQueryBuilder("j")
            .where("j.clubId IN (:...ids)", { ids: clubIds })
            .orWhere(licencesChamp.length ? "j.licence IN (:...lics)" : "1 = 0", { lics: licencesChamp })
            .getMany();
    const byLicence = new Map(joueursTous.filter((j) => j.licence).map((j) => [j.licence, j]));
    // Index club + nom (ordre de la base conserve) : un balayage complet de la liste pour chacun des
    // ~500 joueurs du championnat coutait l'essentiel de la requete.
    const parClubEtNom = new Map<string, Joueur[]>();
    for (const j of joueursTous) {
      const cle = `${j.clubId}|${norm(j.nom)}`;
      const liste = parClubEtNom.get(cle);
      if (liste) liste.push(j);
      else parClubEtNom.set(cle, [j]);
    }
    const findJoueurEnBase = (a: Acc): Joueur | null => {
      if (a.licence && byLicence.has(a.licence)) return byLicence.get(a.licence)!;
      const pn = norm(a.prenom);
      return parClubEtNom.get(`${a.clubId}|${norm(a.nom)}`)?.find((j) => pn === "" || norm(j.prenom).startsWith(pn[0])) ?? null;
    };

    // Saisies manuelles (buts / passes) de chaque equipe du championnat.
    const saisiesParEquipe = new Map<string, Map<string, { buts: number | null; passesDecisives: number | null }>>();
    await Promise.all(
      [...equipeIds].map(async (eid) => {
        saisiesParEquipe.set(eid, await this.saisiesEquipe(eid));
      }),
    );

    return (
      [...accByKey.values()]
        .filter((a) => a.matchs > 0)
        .map((a) => {
          const j = findJoueurEnBase(a);
          const saisie = j ? saisiesParEquipe.get(a.equipeId)?.get(j.id) : undefined;
          const buts = saisie?.buts ?? a.stats.buts;
          return {
            id: j?.id ?? null,
            licence: a.licence,
            nom: a.nom,
            prenom: a.prenom,
            clubId: a.clubId,
            equipeId: a.equipeId,
            matchs: a.matchs,
            titularisations: a.titularisations,
            minutes: a.minutes,
            buts,
            butsMarques: buts,
            passesDecisives: saisie?.passesDecisives ?? a.stats.passesDecisives,
            cartonsJaunes: a.stats.cartonsJaunes,
            cartonsRouges: a.stats.cartonsRouges,
            // Profil persistant (poste, numero) ; pas de compteur global.
            poste: j?.poste ?? null,
            numeroFavori: j?.numeroFavori ?? null,
            scoreFatigue: null,
            fatigueDetail: null,
            noteMoyenne: noteIndicative(a.matchs, a.stats.cartonsRouges),
          };
        })
        // A egalite de matchs : ordre alphabetique, jamais l'ordre de lecture de la base.
        .sort(
          (a, b) =>
            b.matchs - a.matchs ||
            a.nom.localeCompare(b.nom) ||
            (a.prenom ?? "").localeCompare(b.prenom ?? "") ||
            a.clubId.localeCompare(b.clubId),
        )
    );
  }

  /**
   * Buts / passes saisis a la main pour une equipe, par joueur. Seule une
   * valeur non nulle prime sur le calcul depuis les feuilles.
   */
  private async saisiesEquipe(equipeId: string) {
    const rows = await this.statsEquipeRepo.find({ where: { equipeId } });
    return new Map(rows.map((r) => [r.joueurId, { buts: r.buts, passesDecisives: r.passesDecisives }]));
  }

  /**
   * Enregistre les buts / passes d'un joueur dans une equipe (donc une saison).
   * `undefined` laisse la valeur en l'etat, `null` l'efface (retour au calcul
   * depuis les feuilles). Une ligne devenue vide est supprimee.
   */
  async definirStatEquipe(joueurId: string, equipeId: string, dto: StatEquipeDto, opts: { admin?: boolean } = {}) {
    const j = await this.findOne(joueurId);
    const eq = await this.equipesRepo.findOne({ where: { id: equipeId } });
    if (!eq) throw new NotFoundException(`Équipe ${equipeId} introuvable`);
    if (!opts.admin) this.exigerMemeClub(j, eq);
    const ligne =
      (await this.statsEquipeRepo.findOne({ where: { joueurId, equipeId } })) ??
      this.statsEquipeRepo.create({ joueurId, equipeId, buts: null, passesDecisives: null });
    if (dto.buts !== undefined) ligne.buts = dto.buts;
    if (dto.passesDecisives !== undefined) ligne.passesDecisives = dto.passesDecisives;
    if (ligne.buts == null && ligne.passesDecisives == null) {
      if (ligne.id) await this.statsEquipeRepo.remove(ligne);
      return { joueurId, equipeId, buts: null, passesDecisives: null };
    }
    const saved = await this.statsEquipeRepo.save(ligne);
    return { joueurId, equipeId, buts: saved.buts, passesDecisives: saved.passesDecisives };
  }

  /**
   * Recherche floue par nom/prenom (accents, casse, ordre, fautes de frappe)
   * ou par debut de licence. Classement par pertinence puis par nom. Utilisee
   * par JoueurAddModal (mode "joueur existant").
   *
   * Le scoring se fait en memoire : quelques milliers de joueurs au plus, et
   * un pre-filtre SQL LIKE ferait justement disparaitre les fautes de frappe.
   */
  /**
   * `licencesDuClub` : la recherche par numero de licence ne porte que sur les joueurs de ce club (la licence d'un
   * joueur d'un autre club n'est pas visible : on ne la laisse pas non plus deviner). Absent : toute la base (admin).
   */
  async search(q: string, limit = 20, options: { licencesDuClub?: string | null } = {}): Promise<JoueurRecherche[]> {
    const needle = (q ?? "").trim();
    if (needle.length < 2) return [];
    const parLicence = /^\d{3,}$/.test(needle);
    if (parLicence && "licencesDuClub" in options && options.licencesDuClub !== undefined && !options.licencesDuClub) return [];

    // L'index des noms (calcule une fois, pas a chaque frappe) donne les identifiants des meilleurs ; seules ces fiches sont lues.
    const index = await this.indexNoms.obtenir(() => this.repo.find({ select: ["id", "nom", "prenom", "licence", "clubId"] }));
    const ids = parLicence
      ? chercherParLicence(index, needle, options.licencesDuClub, limit)
      : chercherParNom(index, needle, SEUIL_RECHERCHE, limit);
    if (ids.length === 0) return [];
    const fiches = new Map((await this.repo.find({ where: { id: In(ids) } })).map((j) => [j.id, j]));
    return this.avecParcours(ids.map((id) => fiches.get(id)).filter((j): j is Joueur => !!j));
  }

  /**
   * Recherche avancee (voir recherche-avancee.ts) : on charge les feuilles des deux saisons concernees (celle ou il a
   * joue, celle de la situation), leurs evenements (minutes, buts), les equipes de ces saisons et les fiches.
   */
  async rechercheAvancee(dto: RechercheAvanceeDto, limite = 100): Promise<{ total: number; resultats: ResultatRecherche[] }> {
    const criteres: CriteresRecherche = {
      saisonId: dto.saisonId,
      categorie: dto.categorie?.trim() || null,
      division: dto.division?.trim() || null,
      clubId: dto.clubId || null,
      postes: dto.postes ?? null,
      minMatchs: dto.minMatchs ?? null,
      situation: dto.situationSaisonId
        ? { saisonId: dto.situationSaisonId, statut: (dto.situation ?? "indifferent") as StatutSituation | "indifferent" }
        : null,
    };
    const saisonIds = [...new Set([criteres.saisonId, criteres.situation?.saisonId].filter((id): id is string => !!id))];

    const lignes: LigneFeuille[] = (
      await this.compos
        .createQueryBuilder("c")
        .innerJoin(Match, "m", "m.id = c.match_id")
        .select([
          'c.match_id AS "matchId"',
          'c.cote AS "cote"',
          'c.licence AS "licence"',
          'c.nom AS "nom"',
          'c.prenom AS "prenom"',
          'c.numero AS "numero"',
          'c.titulaire AS "titulaire"',
          'c.minutes AS "minutes"',
          'm.saison_id AS "saisonId"',
          'm.date AS "date"',
          'm.club_dom AS "clubDom"',
          'm.club_ext AS "clubExt"',
          'm.equipe_dom AS "equipeDom"',
          'm.equipe_ext AS "equipeExt"',
        ])
        .where("m.saison_id IN (:...saisonIds)", { saisonIds })
        .getRawMany()
    ).map((l: any) => ({
      matchId: l.matchId,
      saisonId: l.saisonId ?? null,
      date: l.date ?? null,
      cote: l.cote,
      clubId: l.cote === "dom" ? l.clubDom : l.clubExt,
      equipeId: (l.cote === "dom" ? l.equipeDom : l.equipeExt) ?? null,
      licence: l.licence ?? null,
      nom: l.nom,
      prenom: l.prenom ?? null,
      numero: l.numero === null || l.numero === undefined ? null : Number(l.numero),
      // SQLite rend les booleens en 0/1.
      titulaire: l.titulaire === true || l.titulaire === 1 || l.titulaire === "1",
      minutes: Number(l.minutes) || 0,
    }));

    // Evenements de la periode seulement : la saison cible ne sert qu'a la presence sur une feuille.
    const evts = await this.evtsRepo
      .createQueryBuilder("e")
      .innerJoin(Match, "m", "m.id = e.match_id")
      .where("m.saison_id = :saisonId", { saisonId: criteres.saisonId })
      .andWhere("e.type IN (:...types)", { types: ["remplacement", "but"] })
      .getMany();
    const evenements = new Map<string, EvenementFeuille[]>();
    for (const e of evts) (evenements.get(e.matchId) ?? evenements.set(e.matchId, []).get(e.matchId)!).push(e);

    const equipes = new Map<string, EquipeRef>(
      (await this.equipesRepo.find({ where: { saisonId: In(saisonIds) } })).map((e) => [
        e.id,
        {
          id: e.id,
          clubId: e.clubId,
          nom: e.nom,
          categorie: e.categorie ?? null,
          division: e.division ?? null,
          saisonId: e.saisonId ?? null,
        },
      ]),
    );
    const fiches = (await this.repo.find({ select: ["id", "nom", "prenom", "licence", "clubId", "poste", "equipesAttachees"] })).map(
      (j) => ({
        id: j.id,
        nom: j.nom,
        prenom: j.prenom ?? null,
        licence: j.licence ?? null,
        clubId: j.clubId ?? null,
        poste: j.poste ?? null,
        equipesAttachees: j.equipesAttachees ?? null,
      }),
    );

    return rechercherJoueurs(criteres, { lignes, evenements, equipes, fiches }, limite);
  }

  /**
   * Valeurs proposees par le formulaire de recherche avancee : les saisons ouvertes au compte (la plus recente en
   * tete), les niveaux (categorie, division) de chacune d'apres les equipes de la base, et les saisons par defaut
   * (« a joue » : la saison precedant l'actuelle ; situation : l'actuelle).
   */
  async optionsRecherche(voitSaison: (saisonId: string) => boolean) {
    const saisons = (await this.saisonsRepo.find()).filter((s) => voitSaison(s.id)).sort((a, b) => b.anneeDebut - a.anneeDebut);
    const actuelle = saisonActuelle(saisons);
    const precedente = actuelle ? (saisons.find((s) => s.anneeDebut === actuelle.anneeDebut - 1) ?? null) : null;
    const niveaux = new Map<string, { saisonId: string; categorie: string; division: string | null }>();
    const ouvertes = new Set(saisons.map((s) => s.id));
    for (const e of await this.equipesRepo.find({ select: ["saisonId", "categorie", "division"] })) {
      if (!e.saisonId || !ouvertes.has(e.saisonId) || !e.categorie) continue;
      const cle = `${e.saisonId}|${normaliser(e.categorie)}|${normaliser(e.division)}`;
      if (!niveaux.has(cle)) niveaux.set(cle, { saisonId: e.saisonId, categorie: e.categorie, division: e.division ?? null });
    }
    return {
      saisons: saisons.map((s) => ({ id: s.id, nom: s.nom, anneeDebut: s.anneeDebut, actuelle: s.id === actuelle?.id })),
      niveaux: [...niveaux.values()].sort(
        (a, b) => a.categorie.localeCompare(b.categorie) || (a.division ?? "").localeCompare(b.division ?? ""),
      ),
      defauts: { saisonId: precedente?.id ?? actuelle?.id ?? null, situationSaisonId: precedente && actuelle ? actuelle.id : null },
    };
  }

  /**
   * Ajoute a chaque joueur son club LE PLUS RECENT et sa derniere saison connue, lus sur ses feuilles
   * de match (et ses rattachements a une equipe). La fiche ne porte qu'un club, parfois l'ancien :
   * pour un joueur arrive cette saison, c'est le club actuel qu'on veut voir, pas celui d'avant.
   * `derniereSaison.enCours` : c'est la saison en cours (l'active, sinon la plus recente de la base).
   */
  private async avecParcours(joueurs: Joueur[]): Promise<JoueurRecherche[]> {
    if (joueurs.length === 0) return [];
    const { saisons, courante, apps } = await this.parcoursDe(joueurs);
    const derniereDe = (j: Joueur) => derniereApparition(apps.get(j.id) ?? [], saisons);
    const equipeIds = [...new Set(joueurs.map((j) => derniereDe(j)?.equipeId).filter((id): id is string => !!id))];
    const equipes = equipeIds.length ? await this.equipesRepo.find({ where: { id: In(equipeIds) } }) : [];
    const equipeParId = new Map(equipes.map((e) => [e.id, e]));
    return joueurs.map((j) => {
      const parcours = apps.get(j.id) ?? [];
      const derniere = derniereDe(j);
      const equipe = derniere?.equipeId ? equipeParId.get(derniere.equipeId) : undefined;
      const saison = derniereSaison(parcours, saisons);
      return {
        ...j,
        clubId: derniere?.clubId ?? j.clubId,
        derniereSaison: saison
          ? { id: saison.id, nom: saison.nom, court: saisonCourte(saison.nom), enCours: saison.id === courante?.id }
          : null,
        derniereEquipe: equipe ? { id: equipe.id, nom: equipe.nom, categorie: equipe.categorie ?? null } : null,
      };
    });
  }

  /**
   * Parcours de chaque joueur : ses apparitions sur les feuilles de match (par licence, sinon par nom et club de la
   * fiche) et ses rattachements manuels a une equipe. `courante` : la saison active, sinon la plus recente de la base.
   */
  private async parcoursDe(joueurs: Joueur[]): Promise<{
    saisons: Map<string, SaisonRef>;
    courante: Saison | null;
    apps: Map<string, Apparition[]>;
    /** Le numero porte a chacun de ses matchs. */
    numeros: Map<string, NumeroPorte[]>;
  }> {
    const saisonsBase = await this.saisonsRepo.find();
    const saisons = new Map<string, SaisonRef>(saisonsBase.map((s) => [s.id, { id: s.id, nom: s.nom, anneeDebut: s.anneeDebut }]));
    const courante = saisonsBase.find((s) => s.actif) ?? [...saisonsBase].sort((a, b) => b.anneeDebut - a.anneeDebut)[0] ?? null;

    const licences = [...new Set(joueurs.map((j) => j.licence).filter((l): l is string => !!l))];
    const sansLicence = joueurs.filter((j) => !j.licence);
    const qb = this.compos
      .createQueryBuilder("c")
      .innerJoin(Match, "m", "m.id = c.match_id")
      // Alias entre guillemets : Postgres met en minuscules les alias non cites (saisonid), SQLite non.
      .select([
        'c.licence AS "licence"',
        'c.nom AS "nom"',
        'c.prenom AS "prenom"',
        'c.cote AS "cote"',
        'c.numero AS "numero"',
        'm.date AS "date"',
        'm.saison_id AS "saisonId"',
        'm.club_dom AS "clubDom"',
        'm.club_ext AS "clubExt"',
        'm.equipe_dom AS "equipeDom"',
        'm.equipe_ext AS "equipeExt"',
      ]);
    if (licences.length) qb.where("c.licence IN (:...licences)", { licences });
    if (sansLicence.length) {
      qb.orWhere("c.nom IN (:...noms)", { noms: [...new Set(sansLicence.map((j) => j.nom))] });
    }
    const lignes: {
      licence: string | null;
      nom: string;
      prenom: string | null;
      cote: string;
      numero: number | string | null;
      date: string | null;
      saisonId: string | null;
      clubDom: string;
      clubExt: string;
      equipeDom: string | null;
      equipeExt: string | null;
    }[] = licences.length || sansLicence.length ? await qb.getRawMany() : [];

    const equipeIds = [...new Set(joueurs.flatMap((j) => j.equipesAttachees ?? []))];
    const equipes = equipeIds.length ? await this.equipesRepo.find({ where: { id: In(equipeIds) } }) : [];
    const equipeParId = new Map(equipes.map((e) => [e.id, e]));

    const apps = new Map<string, Apparition[]>();
    const numeros = new Map<string, NumeroPorte[]>();
    for (const j of joueurs) {
      const portes: NumeroPorte[] = [];
      const cle = `${normaliser(j.nom)}|${normaliser(j.prenom)}`;
      const liste: Apparition[] = [];
      for (const l of lignes) {
        const club = l.cote === "dom" ? l.clubDom : l.clubExt;
        const estLui = j.licence
          ? l.licence === j.licence
          : !l.licence && club === j.clubId && `${normaliser(l.nom)}|${normaliser(l.prenom)}` === cle;
        if (estLui) {
          liste.push({
            clubId: club,
            saisonId: l.saisonId,
            date: l.date,
            equipeId: (l.cote === "dom" ? l.equipeDom : l.equipeExt) ?? null,
          });
          portes.push({ numero: l.numero === null ? null : Number(l.numero), date: parseDateFlexible(l.date) });
        }
      }
      const rattaches = (j.equipesAttachees ?? []).map((id) => equipeParId.get(id)).filter((e): e is Equipe => !!e);
      liste.push(...apparitionsDesEquipes(rattaches));
      apps.set(j.id, liste);
      numeros.set(j.id, portes);
    }
    return { saisons, courante, apps, numeros };
  }

  /**
   * Recalcule le statut de mutation d'un joueur d'apres son parcours de clubs (voir features/joueurs/parcours-joueur.ts).
   * Appele quand son effectif change : ajoute a l'effectif d'une saison, il y est present meme sans match.
   */
  private async recalculerStatutMutation(j: Joueur): Promise<Joueur> {
    const { saisons, apps } = await this.parcoursDe([j]);
    const statut = statutMutationDeduit({
      actuel: j.statutMutation,
      saisi: statutSaisi(j.statutMutation, j.statutMutationSaisi),
      changement: changementDeClub(apps.get(j.id) ?? [], saisons),
      parDefaut: "Non connu",
    });
    if (statut === j.statutMutation) return j;
    j.statutMutation = statut;
    return this.repo.save(j);
  }

  /** Defense en profondeur : le controleur verifie deja le perimetre, le service refuse toute ecriture entre deux clubs. */
  private exigerMemeClub(j: Pick<Joueur, "clubId">, eq: Pick<Equipe, "clubId">): void {
    if (!j.clubId || j.clubId !== eq.clubId) throw new ForbiddenException("Ce joueur n'est pas de ton club.");
  }

  /** Attache un joueur existant a une equipe. */
  async attachEquipe(joueurId: string, equipeId: string, opts: { admin?: boolean } = {}): Promise<Joueur> {
    const j = await this.repo.findOne({ where: { id: joueurId } });
    if (!j) throw new NotFoundException(`Joueur ${joueurId} introuvable`);
    const eq = await this.equipesRepo.findOne({ where: { id: equipeId } });
    if (!eq) throw new NotFoundException(`Équipe ${equipeId} introuvable`);
    if (!opts.admin) this.exigerMemeClub(j, eq);
    const list = new Set(j.equipesAttachees ?? []);
    list.add(equipeId);
    j.equipesAttachees = [...list];
    const saved = await this.recalculerStatutMutation(await this.repo.save(j));
    this.log.debug(`[attach] joueur ${joueurId} -> equipe ${equipeId} (${saved.equipesAttachees.length} equipe(s) attachee(s))`);
    return saved;
  }

  /** Detache un joueur d'une equipe. Le joueur reste en BDD. */
  async detachEquipe(joueurId: string, equipeId: string): Promise<Joueur> {
    const j = await this.repo.findOne({ where: { id: joueurId } });
    if (!j) throw new NotFoundException(`Joueur ${joueurId} introuvable`);
    j.equipesAttachees = (j.equipesAttachees ?? []).filter((id) => id !== equipeId);
    return this.recalculerStatutMutation(await this.repo.save(j));
  }

  /**
   * Cree un nouveau joueur ET l'attache directement a l'equipe donnee.
   * Tous les champs sauf le nom sont optionnels. Pas de stats (matchs,
   * buts, etc.) -> elles se constitueront automatiquement quand des
   * FMI seront importees.
   */
  async createDansEquipe(equipeId: string, data: CreateJoueurDansEquipeDto): Promise<Joueur> {
    const eq = await this.equipesRepo.findOne({ where: { id: equipeId } });
    if (!eq) throw new NotFoundException(`Équipe ${equipeId} introuvable`);
    if (!data.nom || !data.nom.trim()) {
      throw new BadRequestException(`Le nom du joueur est requis`);
    }
    // clubId n'arrive different du club de l'equipe que pour l'administrateur (le controleur le force sinon) : on ne verifie que
    // celui-la. Une chaine vide n'est pas un club, et un club inconnu donne 400 (pas d'erreur de cle etrangere).
    let clubId = eq.clubId;
    if (data.clubId != null && data.clubId !== eq.clubId) {
      clubId = data.clubId.trim();
      if (!clubId || !(await this.clubsRepo.existsBy({ id: clubId }))) throw new BadRequestException("Club introuvable");
    }
    // Champs nommes un a un : jamais d'id ni de champ interne venant du client. `null` -> `undefined` (le front envoie des null).
    const id = randomUUID();
    await this.repo.insert({
      id, // genere cote serveur : insert() ne peut pas cibler une ligne existante
      nom: data.nom.trim(),
      prenom: data.prenom?.trim() || undefined,
      clubId,
      equipesAttachees: [equipeId],
      poste: data.poste || undefined,
      posteSaisi: !!data.poste,
      numeroFavori: data.numeroFavori ?? undefined,
      licence: data.licence ?? undefined,
      statutMutation: data.statutMutation ?? undefined,
      // Un statut choisi a la creation (autre que « Non connu ») est une saisie du staff : le calcul automatique le respecte.
      statutMutationSaisi: !!data.statutMutation && data.statutMutation !== "Non connu",
      commentaire: data.commentaire ?? undefined,
      dateNaissance: data.dateNaissance ?? undefined,
      tailleCm: data.tailleCm ?? undefined,
      poidsKg: data.poidsKg ?? undefined,
      piedFort: data.piedFort ?? undefined,
      // Stats a zero, calculees ensuite par derivation au prochain match.
      matchs: 0,
      titularisations: 0,
      minutes: 0,
      buts: 0,
      passesDecisives: 0,
      cartonsJaunes: 0,
      cartonsRouges: 0,
      blessuresAnt: 0,
    });
    this.indexNoms.invalider();
    return this.findOne(id);
  }

  async findOne(id: string) {
    const j = await this.repo.findOne({ where: { id } });
    if (!j) throw new NotFoundException(`Joueur ${id} introuvable`);
    return j;
  }

  /**
   * Frequence d'utilisation des numeros de maillot par un joueur, sur
   * l'ensemble de ses matchs (toutes equipes / saisons confondues).
   * Le matching se fait par licence si dispo, sinon par nom+prenom du
   * joueur en base. Retourne `{ "6": 3, "8": 5, "10": 1 }` par exemple.
   */
  async numerosFreq(joueurId: string): Promise<Record<number, number>> {
    const j = await this.findOne(joueurId);
    // Filtrage SQL : on selectionne UNIQUEMENT les compositions de ce
    // joueur, soit par licence (clef forte), soit par nom+prenom. Au
    // lieu de charger toutes les compositions de la base (potentiellement
    // des milliers) puis filtrer en memoire.
    const qb = this.compos.createQueryBuilder("c").select(["c.numero"]);
    if (j.licence) {
      qb.where("c.licence = :lic", { lic: j.licence });
    } else if (j.prenom) {
      qb.where("LOWER(TRIM(c.nom)) = LOWER(TRIM(:nom)) AND LOWER(TRIM(c.prenom)) = LOWER(TRIM(:prenom))", { nom: j.nom, prenom: j.prenom });
    } else {
      qb.where("LOWER(TRIM(c.nom)) = LOWER(TRIM(:nom))", { nom: j.nom });
    }
    const compos = await qb.getMany();
    const freq: Record<number, number> = {};
    for (const c of compos) {
      if (typeof c.numero !== "number" || c.numero <= 0) continue;
      freq[c.numero] = (freq[c.numero] ?? 0) + 1;
    }
    return freq;
  }

  /** Compositions d'un joueur : licence si connue, sinon nom + prenom. */
  private composDuJoueur(j: Joueur): Promise<Composition[]> {
    const qb = this.compos.createQueryBuilder("c");
    if (j.licence) {
      qb.where("c.licence = :lic", { lic: j.licence });
    } else if (j.prenom) {
      qb.where("LOWER(TRIM(c.nom)) = LOWER(TRIM(:nom)) AND LOWER(TRIM(c.prenom)) = LOWER(TRIM(:prenom))", { nom: j.nom, prenom: j.prenom });
    } else {
      qb.where("LOWER(TRIM(c.nom)) = LOWER(TRIM(:nom))", { nom: j.nom });
    }
    return qb.getMany();
  }

  /**
   * Derniers matchs joues par le joueur, du plus recent au plus ancien,
   * restreints a une saison quand `saisonId` est donne. Chaque ligne porte
   * l'adversaire, le score de SON point de vue et sa feuille personnelle
   * (titulaire, minutes, buts, passes, cartons) : la fiche joueur n'a plus a
   * charger chaque match un par un.
   */
  async matchsJoues(joueurId: string, saisonId?: string, limite = 8) {
    const j = await this.findOne(joueurId);
    const composJoueur = await this.composDuJoueur(j);
    if (composJoueur.length === 0) return [];
    const matchIds = [...new Set(composJoueur.map((c) => c.matchId))];
    const matchs = (await this.matchsRepo.createQueryBuilder("m").whereInIds(matchIds).getMany()).filter(
      (m) => !saisonId || m.saisonId === saisonId,
    );
    if (matchs.length === 0) return [];
    const matchById = new Map(matchs.map((m) => [m.id, m]));
    const evts = await this.evtsRepo
      .createQueryBuilder("e")
      .where("e.match_id IN (:...ids)", { ids: matchs.map((m) => m.id) })
      .getMany();
    const evtsByMatch = new Map<string, EvenementMatch[]>();
    for (const e of evts) {
      const arr = evtsByMatch.get(e.matchId) ?? [];
      arr.push(e);
      evtsByMatch.set(e.matchId, arr);
    }

    const lignes: any[] = [];
    for (const c of composJoueur) {
      const m = matchById.get(c.matchId);
      if (!m || !estMatchJoue(m)) continue; // un match a venir n'entre dans aucune ligne de la fiche
      const evtsDuMatch = evtsByMatch.get(m.id) ?? [];
      const minutes = minutesJouees(c, evtsDuMatch);
      if (!c.titulaire && minutes === 0) continue; // reste sur le banc
      const dom = c.cote === "dom";
      lignes.push({
        matchId: m.id,
        date: m.date ?? null,
        journee: m.journee ?? null,
        clubId: dom ? m.clubDom : m.clubExt,
        adversaireId: dom ? m.clubExt : m.clubDom,
        domicile: dom,
        scoreEquipe: dom ? m.scoreDom : m.scoreExt,
        scoreAdversaire: dom ? m.scoreExt : m.scoreDom,
        titulaire: c.titulaire,
        minutes,
        numero: c.numero ?? null,
        ...statsDuMatch(c, evtsDuMatch),
      });
    }
    return (
      lignes
        // Dates au format "jj/mm/aaaa" (FMI) ou ISO : on compare des timestamps, pas des chaines.
        .sort((a, b) => (parseDateFlexible(b.date) ?? 0) - (parseDateFlexible(a.date) ?? 0))
        .slice(0, limite)
    );
  }

  /**
   * Historique club/equipe du joueur, groupe par saison. Pour chaque
   * saison ou il a au moins un match, on remonte :
   *  - le nom de la saison ("2024-2025")
   *  - la liste des equipes ou il a evolue (peut etre plusieurs si
   *    monte/descend entre categories au cours de la saison)
   *  - le nombre de matchs joues dans chacune
   *
   * Utile pour afficher un "parcours" du joueur saison par saison.
   */
  async historique(joueurId: string): Promise<any[]> {
    const j = await this.findOne(joueurId);

    // 1) Filtre SQL : recupere UNIQUEMENT les compos de ce joueur.
    const composJoueur = await this.composDuJoueur(j);
    // Un joueur jamais aligne mais attache a un effectif (recrue d'une saison
    // en preparation) a quand meme un parcours : ses lignes a 0 (etape 6a).
    const attachedEqIds: string[] = j.equipesAttachees ?? [];
    if (composJoueur.length === 0 && attachedEqIds.length === 0) return [];

    // 2) Recupere UNIQUEMENT les matchs concernes en 1 seule query.
    const matchIds = [...new Set(composJoueur.map((c) => c.matchId))];
    const matchs = matchIds.length === 0 ? [] : await this.matchsRepo.createQueryBuilder("m").whereInIds(matchIds).getMany();
    const matchById = new Map(matchs.map((m) => [m.id, m]));

    // Evenements de ces matchs : les minutes ne sont pas stockees sur les
    // compositions importees (0), on les deduit des remplacements comme
    // effectif() ; buts, passes et cartons viennent des memes evenements.
    const evts =
      matchIds.length === 0
        ? []
        : await this.evtsRepo.createQueryBuilder("e").where("e.match_id IN (:...ids)", { ids: matchIds }).getMany();
    const evtsByMatch = new Map<string, EvenementMatch[]>();
    for (const e of evts) {
      const arr = evtsByMatch.get(e.matchId) ?? [];
      arr.push(e);
      evtsByMatch.set(e.matchId, arr);
    }

    // 3) Recupere UNIQUEMENT les equipes referencees par ces matchs.
    const equipeIds = new Set<string>();
    for (const m of matchs) {
      if (m.equipeDomId) equipeIds.add(m.equipeDomId);
      if (m.equipeExtId) equipeIds.add(m.equipeExtId);
    }
    const equipeById = new Map<string, Equipe>();
    if (equipeIds.size > 0) {
      const equipes = await this.equipesRepo
        .createQueryBuilder("e")
        .whereInIds([...equipeIds])
        .getMany();
      for (const e of equipes) equipeById.set(e.id, e);
    }

    // 4) Saisons : que celles referencees.
    const saisonIds = new Set<string>();
    for (const m of matchs) if (m.saisonId) saisonIds.add(m.saisonId);
    const saisonById = new Map<string, Saison>();
    if (saisonIds.size > 0) {
      const ss = await this.saisonsRepo
        .createQueryBuilder("s")
        .whereInIds([...saisonIds])
        .getMany();
      for (const s of ss) saisonById.set(s.id, s);
    }

    // 5) Agregation memoire : par (saisonId, equipeId, clubId).
    type Cle = { saisonId: string | null; equipeId: string | null; clubId: string };
    type AccLigne = {
      cle: Cle;
      matchs: number;
      minutes: number;
      titu: number;
      stats: StatsMatch;
      numeros: Record<number, number>;
    };
    const accByKey = new Map<string, AccLigne>();
    for (const c of composJoueur) {
      const m = matchById.get(c.matchId);
      if (!m) continue;
      const { clubId, equipeId } = equipeDuCote(m, c.cote);
      const saisonId = m.saisonId ?? null;
      const key = `${saisonId ?? ""}|${equipeId ?? clubId}`;
      let a = accByKey.get(key);
      if (!a) {
        a = { cle: { saisonId, equipeId, clubId }, matchs: 0, minutes: 0, titu: 0, stats: { ...STATS_MATCH_VIDES }, numeros: {} };
        accByKey.set(key, a);
      }
      const evtsDuMatch = evtsByMatch.get(c.matchId) ?? [];
      a.stats = cumuler(a.stats, statsDuMatch(c, evtsDuMatch));
      // Un remplacant reste sur le banc n'a pas joue (comme effectif()) : la
      // ligne d'equipe existe, mais le match n'est pas compte.
      const minutes = minutesJouees(c, evtsDuMatch);
      if (!c.titulaire && minutes === 0) continue;
      a.matchs++;
      a.minutes += minutes;
      if (c.titulaire) a.titu++;
      if (typeof c.numero === "number" && c.numero > 0) a.numeros[c.numero] = (a.numeros[c.numero] ?? 0) + 1;
    }

    // 6a) AJOUT : equipes attachees manuellement sans matchs joues
    // (typiquement joueur ajoute a un nouvel effectif de saison future).
    // On les inclut dans l'historique avec stats a 0 pour matcher le
    // comportement demande : "historique avec une nouvelle ligne si
    // dans un effectif".
    if (attachedEqIds.length > 0) {
      // Fetch les equipes attachees qui ne sont pas deja dans equipeById
      const missingIds = attachedEqIds.filter((id) => !equipeById.has(id));
      if (missingIds.length > 0) {
        const missing = await this.equipesRepo.createQueryBuilder("e").whereInIds(missingIds).getMany();
        for (const e of missing) equipeById.set(e.id, e);
        // Ajoute aussi leurs saisons si non deja fetch
        const missingSaisonIds = missing.map((e) => e.saisonId).filter((sid): sid is string => !!sid && !saisonById.has(sid));
        if (missingSaisonIds.length > 0) {
          const ss = await this.saisonsRepo.createQueryBuilder("s").whereInIds(missingSaisonIds).getMany();
          for (const s of ss) saisonById.set(s.id, s);
        }
      }
      // Pour chaque equipe attachee, ajoute une ligne SI aucune compo
      // pour cette equipe n'existe deja dans l'aggregation.
      for (const eqId of attachedEqIds) {
        const eq = equipeById.get(eqId);
        if (!eq) continue;
        const key = `${eq.saisonId ?? ""}|${eqId}`;
        if (accByKey.has(key)) continue; // deja represente par ses matchs
        accByKey.set(key, {
          cle: { saisonId: eq.saisonId ?? null, equipeId: eqId, clubId: eq.clubId },
          matchs: 0,
          minutes: 0,
          titu: 0,
          stats: { ...STATS_MATCH_VIDES },
          numeros: {},
        });
      }
    }

    // Buts / passes saisis a la main, par equipe (donc par saison).
    const equipeIdsLignes = [...accByKey.values()].map((a) => a.cle.equipeId).filter((x): x is string => !!x);
    const saisies =
      equipeIdsLignes.length === 0
        ? []
        : await this.statsEquipeRepo
            .createQueryBuilder("s")
            .where("s.joueurId = :jid", { jid: joueurId })
            .andWhere("s.equipeId IN (:...eids)", { eids: equipeIdsLignes })
            .getMany();
    const saisieParEquipe = new Map(saisies.map((r) => [r.equipeId, r]));

    // 6) Resultat groupe par saison + tri.
    const bySaison = new Map<string, { saison: any; lignes: any[] }>();
    for (const [, a] of accByKey) {
      const sid = a.cle.saisonId ?? "_inconnue";
      const saison = a.cle.saisonId ? saisonById.get(a.cle.saisonId) : null;
      if (!bySaison.has(sid)) bySaison.set(sid, { saison, lignes: [] });
      const eq = a.cle.equipeId ? equipeById.get(a.cle.equipeId) : null;
      bySaison.get(sid)!.lignes.push({
        clubId: a.cle.clubId,
        equipeId: a.cle.equipeId,
        equipeNom: eq?.nom ?? null,
        competitionLibelle: eq?.competitionLibelle ?? null,
        poule: eq?.poule ?? null,
        matchs: a.matchs,
        titularisations: a.titu,
        minutes: a.minutes,
        buts: saisieParEquipe.get(a.cle.equipeId ?? "")?.buts ?? a.stats.buts,
        passesDecisives: saisieParEquipe.get(a.cle.equipeId ?? "")?.passesDecisives ?? a.stats.passesDecisives,
        cartonsJaunes: a.stats.cartonsJaunes,
        cartonsRouges: a.stats.cartonsRouges,
        noteMoyenne: a.matchs > 0 ? noteIndicative(a.matchs, a.stats.cartonsRouges) : null,
        // Numeros portes dans CETTE equipe / saison : { "6": 3, "8": 5 }.
        numeros: a.numeros,
      });
    }
    // Totaux de la saison (toutes ses equipes) : ce que la fiche affiche.
    const totaux = (lignes: any[]) => {
      const t = { matchs: 0, titularisations: 0, minutes: 0, buts: 0, passesDecisives: 0, cartonsJaunes: 0, cartonsRouges: 0 };
      const numeros: Record<number, number> = {};
      for (const l of lignes) {
        for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += l[k] ?? 0;
        for (const [n, k] of Object.entries(l.numeros ?? {})) numeros[+n] = (numeros[+n] ?? 0) + (k as number);
      }
      return { ...t, numeros, noteMoyenne: t.matchs > 0 ? noteIndicative(t.matchs, t.cartonsRouges) : null };
    };
    const result = [...bySaison.entries()].map(([sid, v]) => ({
      saisonId: sid === "_inconnue" ? null : sid,
      totaux: totaux(v.lignes),
      saisonNom: (v.saison as any)?.nom ?? "Saison inconnue",
      anneeDebut: (v.saison as any)?.anneeDebut ?? 0,
      saisonActive: !!(v.saison as any)?.actif,
      lignes: v.lignes.sort((a, b) => b.matchs - a.matchs),
    }));
    result.sort((a, b) => (b.anneeDebut ?? 0) - (a.anneeDebut ?? 0));
    return result;
  }

  async create(dto: CreateJoueurDto) {
    const j = this.repo.create({
      ...dto,
      posteSaisi: !!dto.poste,
      statutMutationSaisi: !!dto.statutMutation && dto.statutMutation !== "Non connu",
    });
    const cree = await this.repo.save(j);
    this.indexNoms.invalider();
    return cree;
  }

  async update(id: string, dto: UpdateJoueurDto) {
    const j = await this.findOne(id);
    // Un statut de mutation MODIFIE a la main n'est plus remplace par le calcul automatique.
    const statutModifie = dto.statutMutation !== undefined && dto.statutMutation !== j.statutMutation;
    // De meme pour le poste. Le vider le rend au calcul.
    const posteModifie = dto.poste !== undefined && (dto.poste || null) !== (j.poste ?? null);
    Object.assign(j, dto);
    if (posteModifie) {
      j.posteSaisi = !!dto.poste;
      if (!dto.poste) j.poste = posteDepuisMatchs((await this.parcoursDe([j])).numeros.get(j.id) ?? []);
    }
    if (statutModifie) j.statutMutationSaisi = true;
    const modifie = await this.repo.save(j);
    this.indexNoms.invalider();
    return modifie;
  }

  async remove(id: string) {
    const j = await this.findOne(id);
    await this.repo.remove(j);
    this.indexNoms.invalider();
    return { ok: true, id };
  }
}
