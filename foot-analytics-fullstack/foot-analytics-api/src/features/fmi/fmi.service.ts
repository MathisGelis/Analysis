// src/features/fmi/fmi.service.ts
//
// Import des feuilles de match FFF (FMI).
// Flux : upload PDF -> execution de parser/parse_fmi.py (Python) ->
//        normalisation -> creation du Match + compositions + evenements.
// Apres import, les effectifs (tous clubs) et le classement sont recalcules
// automatiquement a partir des matchs (sauf si recompute=false, utile pour
// les gros lots ou l'on recalcule une seule fois a la fin).

import { FeuillePapierDto } from "./feuille-papier.dto";
import { feuillePapierVersParse } from "./feuille-papier";
import {
  BadRequestException,
  ConflictException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { mkdtemp, writeFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

import { ActeurAudit, JournalAuditService } from "@/features/audit/journal-audit.service";
import { MatchsService } from "@/features/matchs/matchs.service";
import { ClubsService } from "@/features/clubs/clubs.service";
import { DerivationService } from "@/features/derivation/derivation.service";
import { cleNomClub, clubParAbrege, sansSuffixeEquipe } from "@/features/clubs/nom-club";
import { ArbitresService } from "@/features/arbitres/arbitres.service";
import { CoachsService } from "@/features/coachs/coachs.service";
import { EquipesService } from "@/features/equipes/equipes.service";
import { SaisonsService } from "@/features/saisons/saisons.service";
import { estCartonDuStaff } from "./carton-staff";
import { DelaiParseurDepasse, entierPositif, executerParseur } from "./fmi-limites";

// Normalise une chaine pour comparaison (NFD + lowercase + trim).
function norm(s?: string | null): string {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Resume d'une erreur pour le journal du serveur, sans donnee personnelle : la sortie du parseur ou le message d'une
 * erreur de base peuvent citer un nom lu sur la feuille. On garde le code de sortie et le type d'erreur.
 */
export function resumeErreur(e: any): string {
  const code = e?.code != null ? `code ${e.code}` : null;
  const derniere =
    String(e?.stderr ?? "")
      .trim()
      .split("\n")
      .pop() ?? "";
  const type = (derniere.match(/^([A-Za-z_][\w.]*(Error|Exception))\b/) ?? [])[1] ?? e?.name ?? "Error";
  return [type, code].filter(Boolean).join(", ");
}

const PDF_MAGIC = Buffer.from("%PDF-");

/** Vrai si le contenu commence par la signature d'un PDF ("%PDF-"). */
export function estPdf(buffer?: Buffer | null): boolean {
  return !!buffer && buffer.length >= PDF_MAGIC.length && buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC);
}

type CacheClubs = {
  clubsByCleanedName: Map<string, string>;
  clubsByFff: Map<string, string>;
  clean: (s: string) => string;
  /** Les clubs connus (id, nom), pour reconnaitre un sigle (FCLCR = FC Lyon Croix Rousse). */
  clubs?: { id: string; nom: string }[];
};

@Injectable()
export class FmiService {
  private readonly log = new Logger("FMI");

  constructor(
    private cfg: ConfigService,
    private matchs: MatchsService,
    private clubs: ClubsService,
    private derivation: DerivationService,
    private arbitres: ArbitresService,
    private coachs: CoachsService,
    private equipes: EquipesService,
    private saisons: SaisonsService,
    @Optional() private journal?: JournalAuditService,
  ) {}

  /**
   * Provenance d'une feuille importee : date d'import et compte importateur sur le match, et une trace d'audit sans
   * donnee personnelle (numero de la rencontre, identifiant du match, nouvelle feuille ou mise a jour).
   */
  private async noterProvenance(
    match: { id: string; numeroFmi?: string | null },
    reimport: boolean,
    acteur?: ActeurAudit | null,
    source: "pdf" | "papier" = "pdf",
    extra: Record<string, unknown> = {},
  ) {
    await this.matchs.noterImportFmi(match.id, acteur?.id ?? null);
    await this.journal?.noter("fmi.import", {
      acteur,
      cible: `match:${match.id}`,
      details: { numeroFmi: match.numeroFmi ?? null, miseAJour: reimport, source, ...extra },
    });
  }

  /** Entier strictement positif lu en config, sinon la valeur par defaut. */
  private entierConfig(cle: string, defaut: number): number {
    return entierPositif(this.cfg.get<string | number>(cle), defaut);
  }

  private parsesActifs = 0;
  private readonly fileAttente: (() => void)[] = [];

  /** Limite le nombre de parseurs Python simultanes (FMI_MAX_CONCURRENT_PARSES) ; les autres attendent leur tour. */
  private async avecLimite<T>(tache: () => Promise<T>): Promise<T> {
    const max = this.entierConfig("FMI_MAX_CONCURRENT_PARSES", 2);
    if (this.parsesActifs >= max) {
      if (this.fileAttente.length >= this.entierConfig("FMI_MAX_QUEUE", 10)) {
        throw new ServiceUnavailableException("Trop d'imports en cours, reessayez dans un instant.");
      }
      await new Promise<void>((resolve) => this.fileAttente.push(resolve));
    } else {
      this.parsesActifs++;
    }
    try {
      return await tache();
    } finally {
      const suivant = this.fileAttente.shift();
      if (suivant) {
        suivant(); // la place est transmise directement au suivant
      } else {
        this.parsesActifs--;
      }
    }
  }

  /** Erreur HTTP sans detail interne pour un parseur tue sur delai. */
  private erreurDelai(): GatewayTimeoutException {
    return new GatewayTimeoutException("Le traitement du PDF a depasse le delai autorise.");
  }

  /** Execute le parser Python sur un buffer PDF et renvoie le JSON parse. */
  async parseBuffer(buffer: Buffer, filename: string): Promise<any> {
    return this.avecLimite(() => this.parseBufferSansLimite(buffer, filename));
  }

  private async parseBufferSansLimite(buffer: Buffer, filename: string): Promise<any> {
    const python = this.cfg.get<string>("PYTHON_BIN", "python3");
    const parser = this.cfg.get<string>("FMI_PARSER_PATH", "parser/parse_fmi.py");
    const dir = await mkdtemp(join(tmpdir(), "fmi-"));
    const pdfPath = join(dir, filename.replace(/[^\w.\-]/g, "_") || "feuille.pdf");
    try {
      await writeFile(pdfPath, buffer);
      const { stdout } = await executerParseur(python, [parser, pdfPath], {
        maxBuffer: 1024 * 1024 * 20,
        delaiMs: this.entierConfig("FMI_PARSE_TIMEOUT_MS", 30000),
      });
      return JSON.parse(stdout);
    } catch (e: any) {
      this.log.error(`Echec parsing FMI : ${resumeErreur(e)}`);
      if (e instanceof DelaiParseurDepasse) throw this.erreurDelai();
      throw new BadRequestException(
        "Impossible de parser ce PDF. Verifiez qu'il s'agit bien d'une FMI FFF " +
          "et que Python + pdfplumber sont installes (voir parser/requirements.txt).",
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  /**
   * Parse en **batch** plusieurs PDF en UN seul lancement Python.
   *
   * Le startup de Python + import de pdfplumber coute ~230ms par appel ;
   * sur un import de 220 FMI on economise donc ~50s rien qu'en startup.
   * Le parser sait deja gerer un dossier via --batch.
   */
  async parseBuffersBatch(
    files: { buffer: Buffer; originalname: string }[],
  ): Promise<{ originalname: string; parsed: any | null; error?: string }[]> {
    if (files.length === 0) return [];
    return this.avecLimite(() => this.parseBuffersBatchSansLimite(files));
  }

  private async parseBuffersBatchSansLimite(
    files: { buffer: Buffer; originalname: string }[],
  ): Promise<{ originalname: string; parsed: any | null; error?: string }[]> {
    const python = this.cfg.get<string>("PYTHON_BIN", "python3");
    const parser = this.cfg.get<string>("FMI_PARSER_PATH", "parser/parse_fmi.py");
    const dir = await mkdtemp(join(tmpdir(), "fmi-batch-"));
    const inDir = join(dir, "in");
    const outDir = join(dir, "out");
    const { mkdir, readFile, readdir } = await import("fs/promises");
    await mkdir(inDir, { recursive: true });
    await mkdir(outDir, { recursive: true });

    // Mapping nom-sur-disque -> nom d'origine (pour la reconciliation).
    // On numerote pour eviter les collisions et caracteres exotiques.
    const mapping = new Map<string, string>();
    try {
      await Promise.all(
        files.map(async (f, i) => {
          const safe = `f${i.toString().padStart(4, "0")}_${f.originalname.replace(/[^\w.\-]/g, "_") || "feuille.pdf"}`;
          mapping.set(safe, f.originalname);
          await writeFile(join(inDir, safe), f.buffer);
        }),
      );

      // Lancement unique : python parse_fmi.py --batch <inDir> --output <outDir>
      // Delai : un delai de base par fichier, plafonne par FMI_BATCH_MAX_TIMEOUT_MS.
      const delaiMs = Math.min(
        this.entierConfig("FMI_PARSE_TIMEOUT_MS", 30000) * files.length,
        this.entierConfig("FMI_BATCH_MAX_TIMEOUT_MS", 120000),
      );
      await executerParseur(python, [parser, inDir, "--batch", "--output", outDir], {
        maxBuffer: 1024 * 1024 * 100, // jusqu'a 100MB de stdout (pour les logs)
        delaiMs,
      });

      // Lecture des JSON produits.
      const jsons = await readdir(outDir);
      const byStem = new Map<string, string>(); // stem -> jsonFilename
      for (const j of jsons) {
        if (j.endsWith(".json")) byStem.set(j.replace(/\.json$/, ""), j);
      }
      const results: { originalname: string; parsed: any | null; error?: string }[] = [];
      for (const [safe, original] of mapping.entries()) {
        const stem = safe.replace(/\.pdf$/i, "");
        const jsonFile = byStem.get(stem);
        if (!jsonFile) {
          results.push({
            originalname: original,
            parsed: null,
            error: "Parser n'a pas produit de JSON pour ce fichier",
          });
          continue;
        }
        try {
          const content = await readFile(join(outDir, jsonFile), "utf-8");
          results.push({ originalname: original, parsed: JSON.parse(content) });
        } catch (e: any) {
          results.push({ originalname: original, parsed: null, error: e.message });
        }
      }
      return results;
    } catch (e: any) {
      this.log.error(`Echec parsing batch FMI : ${resumeErreur(e)}`);
      if (e instanceof DelaiParseurDepasse) throw this.erreurDelai();
      throw new BadRequestException("Impossible de parser ces PDF en batch. Verifiez Python + pdfplumber.");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  /** Trouve un club par nom approximatif, ou en cree un nouveau.
   *  La comparaison est stricte : egalite apres normalisation (suppression
   *  des accents, casse, ponctuation, suffixes "FC"/"AS"/"US"...). On NE
   *  fait PAS de includes() large, sinon "Neuville 1" et "Neuville 2"
   *  fusionneraient — ce qui faussait les classements.
   *
   *  Si `cache` est fourni, on l'utilise pour eviter de re-faire findAll
   *  a chaque appel (utile pour les imports en lot).
   */
  /**
   * Strip le suffixe d'equipe (1, 2, 21, B, II...) du nom de club pour
   * obtenir le vrai nom du club FFF. "O. Lyon Sud 21" -> "O. Lyon Sud".
   *
   * Ces suffixes designent l'**equipe** (1ere, 2eme, U20=21) et non un
   * club distinct. Le numero FFF est unique pour un meme club.
   */
  private stripEquipeSuffixe(nom: string): string {
    return sansSuffixeEquipe(nom);
  }

  /** Trouve un club par numero FFF (clef forte) puis par nom normalise.
   *  Le numero FFF est partage entre toutes les equipes d'un meme club,
   *  contrairement au nom qui inclut souvent le suffixe d'equipe
   *  ("O. Lyon Sud 1", "O. Lyon Sud 2", "O. Lyon Sud 21" = meme club 520061).
   */
  private async resolveClub(nom: string, cache?: CacheClubs, numeroFff?: string): Promise<string> {
    // 1) Si numero FFF dispo : match strict en priorite.
    if (numeroFff) {
      if (cache) {
        const byFff = cache.clubsByFff.get(numeroFff);
        if (byFff) return byFff;
      } else {
        const found = await this.clubs.findAll();
        const hit = found.find((c) => (c as any).numeroFff === numeroFff);
        if (hit) return hit.id;
      }
    }

    // 2) Sinon par nom normalise (sans suffixe d'equipe).
    const clean = cache?.clean ?? cleNomClub;
    const target = clean(nom);
    if (!target) {
      throw new BadRequestException(`Nom de club vide : "${nom}"`);
    }
    if (cache) {
      const cached = cache.clubsByCleanedName.get(target) ?? (cache.clubs ? clubParAbrege(nom, cache.clubs) : undefined);
      if (cached) {
        // Met a jour le numero FFF du club s'il n'en a pas encore.
        if (numeroFff) {
          const existingFff = cache.clubsByFff.get(numeroFff);
          if (!existingFff) {
            await this.clubs.update(cached, { numeroFff } as any);
            cache.clubsByFff.set(numeroFff, cached);
          }
        }
        return cached;
      }
    } else {
      const clubs = await this.clubs.findAll();
      const hit = clubs.find((c) => clean(c.nom) === target) ?? clubs.find((c) => c.id === clubParAbrege(nom, clubs));
      if (hit) {
        if (numeroFff && !(hit as any).numeroFff) {
          await this.clubs.update(hit.id, { numeroFff } as any);
        }
        return hit.id;
      }
    }

    // 3) Aucun match : creer le club avec nom propre (sans suffixe).
    const nomPropre = this.stripEquipeSuffixe(nom.trim());
    const created = await this.clubs.create({
      nom: nomPropre || nom.trim(),
      abbr: (nomPropre || nom).slice(0, 3).toUpperCase(),
      numeroFff: numeroFff ?? undefined,
    } as any);
    if (cache) {
      cache.clubsByCleanedName.set(target, created.id);
      cache.clubs?.push({ id: created.id, nom: created.nom });
      if (numeroFff) cache.clubsByFff.set(numeroFff, created.id);
    }
    return created.id;
  }

  /** Construit le cache de clubs au debut d'un batch d'import. */
  private async buildClubCache() {
    const clubs = await this.clubs.findAll();
    const clean = cleNomClub;
    const clubsByCleanedName = new Map<string, string>();
    const clubsByFff = new Map<string, string>();
    for (const c of clubs) {
      clubsByCleanedName.set(clean(c.nom), c.id);
      if ((c as any).numeroFff) clubsByFff.set((c as any).numeroFff, c.id);
    }
    return { clubsByCleanedName, clubsByFff, clean, clubs: clubs.map((c) => ({ id: c.id, nom: c.nom })) };
  }

  /** Transforme le JSON du parser en Match + compositions + evenements.
   *  Valide les champs vitaux uniquement : equipes + score + numero FMI.
   *  Les compositions absentes ou incompletes ne bloquent pas l'import
   *  (le match compte pour le classement meme sans compo). */
  async importParsed(parsed: any, cache?: CacheClubs, rapport: { avertissements: string[] } = { avertissements: [] }) {
    const erreurs: string[] = [];
    if (!parsed?.equipe_recevante?.trim()) erreurs.push("equipe recevante manquante");
    if (!parsed?.equipe_visiteuse?.trim()) erreurs.push("equipe visiteuse manquante");
    if (parsed?.score_recevant == null || parsed?.score_visiteur == null) {
      erreurs.push("score manquant");
    }
    if (!parsed?.numero_match) {
      erreurs.push("numero FMI manquant");
    }
    if (erreurs.length) {
      throw new BadRequestException(`FMI invalide ou illisible : ${erreurs.join(", ")}. ` + "Aucun match n'a ete cree.");
    }
    // Compositions trop courtes : on accepte l'import (le match compte pour
    // le classement) mais on le signale dans le rapport de la feuille.
    const compoCount = (parsed?.compo_recevante?.length ?? 0) + (parsed?.compo_visiteuse?.length ?? 0);
    if (compoCount < 11) {
      rapport.avertissements.push(`compositions incompletes (${compoCount} joueur(s) releves) : effectifs et statistiques partiels`);
    }

    const clubDom = await this.resolveClub(parsed.equipe_recevante, cache, parsed.club_recevant_id ?? undefined);
    const clubExt = await this.resolveClub(parsed.equipe_visiteuse, cache, parsed.club_visiteur_id ?? undefined);

    // Saison : on tente de la deduire de la date du match. Si la date
    // est absente, on retombe sur la saison active (ou null si aucune).
    let saisonId: string | null = null;
    try {
      const saison = parsed.date ? await this.saisons.ensureForDate(parsed.date) : await this.saisons.findActive();
      saisonId = saison?.id ?? null;
    } catch (e: any) {
      this.log.warn(`Saison non deduite (${parsed.date}) : ${e.message}`);
    }
    if (!saisonId) {
      rapport.avertissements.push("saison non determinee : le match n'est rattache a aucune saison");
    }

    // Equipes precises : on cree/recupere une equipe par (club,
    // competition, poule, saison). Deux equipes du meme club mais en
    // competitions differentes (Seniors D2 vs U20 R2) seront donc bien
    // distinctes dans la base.
    let equipeDomId: string | null = null;
    let equipeExtId: string | null = null;
    try {
      const eqDom = await this.equipes.upsertForFmi({
        clubId: clubDom,
        competitionLibelle: parsed.competition ?? null,
        poule: parsed.poule ?? null,
        saisonId,
      });
      const eqExt = await this.equipes.upsertForFmi({
        clubId: clubExt,
        competitionLibelle: parsed.competition ?? null,
        poule: parsed.poule ?? null,
        saisonId,
      });
      equipeDomId = eqDom.id;
      equipeExtId = eqExt.id;
    } catch (e: any) {
      // Non bloquant pour l'import, mais un match sans equipe n'apparait ni
      // dans un effectif ni dans un championnat : on le dit explicitement
      // (cette erreur etait auparavant avalee sans aucune trace).
      this.log.error(`Rattachement des equipes impossible (FMI ${parsed.numero_match}) : ${e.message}`);
      rapport.avertissements.push(`equipes non rattachees (${e.message}) : le match n'apparaitra pas dans les effectifs ni le championnat`);
    }

    // Detection de cote pour les evenements : on compare le nom d'equipe
    // present dans l'evenement (string libre du parser) au nom recevant
    // vs visiteur. Plus fiable que la regex hardcodee precedente.
    const recevNorm = norm(parsed.equipe_recevante);
    const isRecev = (s?: string) => {
      if (!s) return false;
      const e = norm(s);
      return e === "recevante" || e === "recev" || recevNorm.includes(e) || e.includes(recevNorm);
    };

    const compositions = [
      ...(parsed.compo_recevante ?? []).map((p: any) => ({
        cote: "dom",
        numero: p.numero,
        nom: p.nom,
        prenom: p.prenom,
        licence: p.licence,
        titulaire: p.titulaire,
        capitaine: p.capitaine,
      })),
      ...(parsed.compo_visiteuse ?? []).map((p: any) => ({
        cote: "ext",
        numero: p.numero,
        nom: p.nom,
        prenom: p.prenom,
        licence: p.licence,
        titulaire: p.titulaire,
        capitaine: p.capitaine,
      })),
    ];

    const evenements: any[] = [];
    // Les cartons de l'encadrement (entraineur, dirigeant) sont ranges a part : jamais des cartons de joueurs.
    const joueursFeuille = [...(parsed.compo_recevante ?? []), ...(parsed.compo_visiteuse ?? [])].map((p: any) => ({
      licence: p.licence,
      nom: `${p.nom ?? ""} ${p.prenom ?? ""}`.trim(),
    }));
    const staffFeuille = (parsed.encadrement ?? []).map((s: any) => ({ licence: s.licence, nom: s.nom_complet ?? "" }));
    for (const c of parsed.cartons ?? []) {
      evenements.push({
        type: estCartonDuStaff(c, joueursFeuille, staffFeuille) ? "carton_staff" : "carton",
        sousType: c.couleur,
        motif: c.motif,
        minute: c.minute,
        arret: c.arret ?? 0,
        joueur: c.joueur,
        equipe: isRecev(c.equipe) ? "dom" : "ext",
      });
    }
    // Cartons verts (fair-play) : evenement a part, jamais compte comme sanction.
    for (const c of parsed.cartons_verts ?? []) {
      evenements.push({
        type: "carton_vert",
        sousType: "vert",
        motif: c.motif,
        minute: c.minute,
        arret: c.arret ?? 0,
        joueur: c.joueur,
        equipe: isRecev(c.equipe) ? "dom" : "ext",
      });
    }
    for (const s of parsed.remplacements ?? []) {
      evenements.push({
        type: "remplacement",
        minute: s.minute,
        arret: s.arret ?? 0,
        joueur: s.sortant_nom,
        joueur2: s.entrant_nom,
        equipe: isRecev(s.equipe) ? "dom" : "ext",
      });
    }
    // Minimisation : la feuille note la localisation d'une blessure ; on ne garde que l'evenement (il explique un
    // remplacement), jamais la donnee de sante.
    for (const b of parsed.blessures ?? []) {
      evenements.push({
        type: "blessure",
        minute: b.minute,
        arret: b.arret ?? 0,
        joueur: b.joueur,
        equipe: isRecev(b.equipe) ? "dom" : "ext",
      });
    }
    for (const g of parsed.buteurs ?? []) {
      evenements.push({
        type: "but",
        minute: g.minute,
        arret: g.arret ?? 0,
        joueur: g.buteur,
        joueur2: g.passeur,
        equipe: isRecev(g.equipe) ? "dom" : "ext",
      });
    }

    const arbitre = (parsed.officiels ?? []).find((o: any) => /centre/i.test(o.role ?? ""))?.nom_complet ?? null;

    const payload = {
      numeroFmi: parsed.numero_match,
      journee: parsed.journee ?? "—",
      date: parsed.date,
      heure: parsed.heure,
      competition: parsed.competition,
      poule: parsed.poule,
      terrain: parsed.terrain,
      clubDom,
      clubExt,
      equipeDomId,
      equipeExtId,
      saisonId,
      scoreDom: parsed.score_recevant,
      scoreExt: parsed.score_visiteur,
      arbitre,
      // Pas de formation : la FMI n'en contient pas (elle etait auparavant
      // inventee, 4-4-2 / 4-2-3-1, et ECRASAIT la saisie manuelle a chaque
      // reimport). Champs laisses absents : null a la creation, intacts a la
      // mise a jour.
      statut: "joue",
      compositions,
      evenements,
    };

    let savedMatch: any;
    // Upsert : si un match avec ce numero FMI existe deja, on le met a jour
    // (re-import d'une meme feuille) plutot que de violer la contrainte unique.
    if (payload.numeroFmi) {
      const existing = await this.matchs.findByNumeroFmi(payload.numeroFmi);
      if (existing) {
        savedMatch = await this.matchs.update(existing.id, payload as any);
        (savedMatch as any).__reimport = true;
      }
    }
    if (!savedMatch) {
      // Un match deja PROGRAMME entre ces deux clubs (saisi a la main avant la rencontre) est
      // complete par la feuille au lieu d'etre double : son id, donc le plan de jeu qui lui est
      // rattache, est conserve. L'arbitre et le terrain deja saisis servent si la feuille n'en a pas.
      const programme = await this.matchs.trouverProgramme(clubDom, clubExt, payload.date);
      if (programme) {
        savedMatch = await this.matchs.update(programme.id, {
          ...payload,
          arbitre: payload.arbitre ?? programme.arbitre,
          terrain: payload.terrain ?? programme.terrain,
        } as any);
        (savedMatch as any).__reimport = false;
      }
    }
    if (!savedMatch) {
      savedMatch = await this.matchs.create(payload as any);
      (savedMatch as any).__reimport = false;
    }

    // Roles connus FFF : un seul "principal" par match (le central). Les
    // delegues ne sont PAS des arbitres principaux meme s'ils ont "principal"
    // dans leur libelle.
    let principalAffecte = false;
    let assistantsRestants = 2;
    for (const o of parsed.officiels ?? []) {
      const nom = (o.nom_complet ?? "").trim();
      if (!nom) continue;
      // Libelle normalise (sans accents) : la FMI ecrit "Délégué principal",
      // qu'un test sur "delegue" ne reconnaissait pas.
      const roleSrc = norm(o.role);
      // On ignore les delegues / observateurs (pas des arbitres).
      if (/delegue|observateur/.test(roleSrc)) continue;

      let role: string;
      if (!principalAffecte && /arbitre.*(centre|principal)|centre|arbitre.*central/.test(roleSrc)) {
        role = "principal";
        principalAffecte = true;
      } else if (/assistant\s*1|1.*assistant/.test(roleSrc)) {
        role = "assistant1";
      } else if (/assistant\s*2|2.*assistant/.test(roleSrc)) {
        role = "assistant2";
      } else if (/4|quatri/.test(roleSrc)) {
        role = "4e";
      } else if (/assistant|touche/.test(roleSrc)) {
        role = assistantsRestants === 2 ? "assistant1" : "assistant2";
        assistantsRestants--;
      } else {
        role = "autre";
      }
      try {
        const arb = await this.arbitres.upsertByNomComplet(nom);
        const existingLinks = await this.arbitres.listForMatch(savedMatch.id);
        const dup = existingLinks.find((l) => l.arbitreId === arb.id && l.role === role);
        if (!dup) {
          await this.arbitres.addToMatch({
            matchId: savedMatch.id,
            arbitreId: arb.id,
            role,
          });
        }
      } catch (e: any) {
        this.log.warn(`Un arbitre non enregistre (FMI ${parsed.numero_match}) : ${resumeErreur(e)}`);
        rapport.avertissements.push(`arbitre "${nom}" non enregistre`);
      }
    }

    // Encadrement (staff sur le banc) : on cree un coach et un staff_match
    // par membre. On filtre cote derivation pour ignorer les DR
    // (delegues de rencontre).
    // Une feuille sans aucun membre du banc est presque toujours un defaut de lecture : on le signale pour que
    // la feuille soit reimportee apres correction plutot que de laisser un match sans entraineur.
    if ((parsed.encadrement ?? []).length === 0) {
      rapport.avertissements.push("aucun encadrement (entraineur, dirigeant) lu sur la feuille");
    }
    for (const s of parsed.encadrement ?? []) {
      const nomComplet = (s.nom_complet ?? "").trim();
      if (!nomComplet) continue;
      const fonctions = (s.fonction ?? "").trim();
      const coteCoach: "dom" | "ext" = s.equipe === "recevante" ? "dom" : "ext";
      const clubCoach = coteCoach === "dom" ? clubDom : clubExt;
      try {
        const coach = await this.coachs.upsert(nomComplet, s.licence, clubCoach);
        // Anti-doublon (re-import) : on ne recree pas le lien s'il existe deja.
        const existing = await this.coachs.listForMatch(savedMatch.id);
        const dup = existing.find((l) => l.coachId === coach.id && l.cote === coteCoach);
        if (!dup) {
          await this.coachs.addToMatch({
            matchId: savedMatch.id,
            coachId: coach.id,
            cote: coteCoach,
            fonctions,
          });
        }
      } catch (e: any) {
        // Un coach mal parse ne doit pas faire echouer l'import.
        this.log.warn(`Un encadrant non enregistre (FMI ${parsed.numero_match}) : ${resumeErreur(e)}`);
        rapport.avertissements.push(`encadrant "${nomComplet}" non enregistre`);
      }
    }

    return savedMatch;
  }

  private resume(match: any) {
    return {
      score: `${match.scoreDom}-${match.scoreExt}`,
      titulaires: match.compositions?.filter((c: any) => c.titulaire).length ?? 0,
      evenements: match.evenements?.length ?? 0,
    };
  }

  /**
   * Les ecritures d'import passent l'une apres l'autre : deux imports simultanes creaient le meme club (violation d'unicite du
   * numero FFF) ou reecrivaient les liens arbitre-match de l'autre, ce qui donnait des 500 sur Postgres. Le parsing, lui, reste
   * parallele (borne par FMI_MAX_CONCURRENT_PARSES).
   *
   * Limites connues : la file est en memoire, donc elle suppose UNE SEULE instance d'API (comme le limiteur de debit) ; avec
   * plusieurs processus il faudrait un verrou en base (pg_advisory_xact_lock). Elle n'est pas reentrante : un travail ne doit jamais
   * rappeler importPdf / importMany (interblocage). Sa longueur est bornee (FMI_MAX_ECRITURES, 10 par defaut) pour qu'un compte ne
   * puisse pas empiler des imports (et leurs PDF en memoire) sans fin.
   */
  private fileEcritures: Promise<unknown> = Promise.resolve();
  private ecrituresEnAttente = 0;
  private enFile<T>(travail: () => Promise<T>): Promise<T> {
    if (this.ecrituresEnAttente >= this.entierConfig("FMI_MAX_ECRITURES", 10)) {
      throw new ServiceUnavailableException("Trop d'imports en cours, reessayez dans un instant.");
    }
    this.ecrituresEnAttente++;
    const execution = this.fileEcritures.then(travail, travail).finally(() => {
      this.ecrituresEnAttente--;
    });
    this.fileEcritures = execution.catch(() => undefined);
    return execution;
  }

  /**
   * Une feuille PAPIER saisie dans le formulaire (la photo n'est pas envoyee) : on la met dans la forme de la sortie du parseur
   * puis elle suit exactement le meme chemin qu'une FMI numerique (match, compositions, evenements, arbitres, encadrement, derivation).
   */
  async importPapier(dto: FeuillePapierDto, acteur?: ActeurAudit | null) {
    const parsed = feuillePapierVersParse(dto);
    // Date reelle et plausible : une date absurde creerait une saison parasite.
    const [jj, mm, aaaa] = parsed.date.split("/").map(Number);
    const d = new Date(Date.UTC(aaaa, mm - 1, jj));
    const ecart = Math.abs(aaaa - new Date().getUTCFullYear());
    if (d.getUTCFullYear() !== aaaa || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== jj || ecart > 2) {
      throw new BadRequestException("Date du match invalide ou trop eloignee.");
    }
    // Une feuille saisie a la main ne remplace pas un match deja importe (feuille numerique ou autre saisie) : seul un administrateur
    // corrige un match existant, sinon un compte pourrait effacer buts et remplacements d'un match d'un autre club.
    const existant = await this.matchs.findByNumeroFmi(parsed.numero_match);
    if (existant?.fmiImporteeLe && acteur?.role !== "admin") {
      throw new ConflictException("Ce match a deja ete importe : seul un administrateur peut le corriger avec une feuille papier.");
    }
    const rapport = { avertissements: ["feuille papier saisie a la main : relue par le compte qui l'a enregistree"] as string[] };
    const match = await this.enFile(async () => {
      const m = await this.importParsed(parsed, undefined, rapport);
      await this.noterProvenance(
        m,
        (m as any).__reimport === true,
        acteur,
        "papier",
        existant ? { ecrase: true, ancienScore: `${existant.scoreDom}-${existant.scoreExt}` } : undefined,
      );
      await this.derivation.rebuildAll();
      return m;
    });
    return {
      ok: true,
      reimport: (match as any).__reimport === true,
      matchId: match.id,
      numeroFmi: match.numeroFmi,
      resume: this.resume(match),
      avertissements: rapport.avertissements,
    };
  }

  /** Import d'une seule feuille. recompute=true -> derive effectifs+classement. */
  async importPdf(buffer: Buffer, filename: string, recompute = true, acteur?: ActeurAudit | null) {
    const parsed = await this.parseBuffer(buffer, filename);
    const rapport = { avertissements: [] as string[] };
    const match = await this.enFile(async () => {
      const m = await this.importParsed(parsed, undefined, rapport);
      await this.noterProvenance(m, (m as any).__reimport === true, acteur);
      if (recompute) await this.derivation.rebuildAll();
      return m;
    });
    return {
      ok: true,
      reimport: (match as any).__reimport === true,
      matchId: match.id,
      numeroFmi: match.numeroFmi,
      resume: this.resume(match),
      avertissements: rapport.avertissements,
      match,
    };
  }

  /**
   * Import d'un lot de feuilles : on parse en batch (1 seul Python), puis on
   * importe tout en base, puis on recalcule UNE fois a la fin.
   *
   * Renvoie un RAPPORT PAR FICHIER, jamais une exception globale pour un
   * fichier defaillant :
   *   { fichier, ok, statut: "importe" | "mis_a_jour" | "echec",
   *     code (si echec) : "parse_impossible" | "fmi_invalide" | "erreur_interne",
   *     erreur (si echec), avertissements: string[], matchId, numeroFmi, resume }
   */
  async importMany(files: { buffer: Buffer; originalname: string }[], acteur?: ActeurAudit | null) {
    // Phase 1 : parsing en batch. Un seul lancement Python pour tous les
    // fichiers -> on economise N * 230ms de startup pdfplumber.
    const parsedResults = await this.parseBuffersBatch(files);

    const { results, derive } = await this.enFile(async () => {
      // Phase 2 : pre-charge le cache des clubs (evite N findAll en base).
      const cache = await this.buildClubCache();

      // Phase 3 : insertion sequentielle en base avec cache partage.
      const results: RapportFichierFmi[] = [];
      const vusDansLeLot = new Map<string, string>(); // numero FMI -> 1er fichier
      for (const pr of parsedResults) {
        if (!pr.parsed) {
          results.push({
            fichier: pr.originalname,
            ok: false,
            statut: "echec",
            code: "parse_impossible",
            erreur: pr.error ?? "Fichier illisible",
            avertissements: [],
          });
          continue;
        }
        const rapport = { avertissements: [] as string[] };
        const numero: string | undefined = pr.parsed.numero_match;
        if (numero && vusDansLeLot.has(numero)) {
          rapport.avertissements.push(
            `meme numero FMI (${numero}) que ${vusDansLeLot.get(numero)} : doublon dans le lot, le match est mis a jour`,
          );
        } else if (numero) {
          vusDansLeLot.set(numero, pr.originalname);
        }
        try {
          const match = await this.importParsed(pr.parsed, cache, rapport);
          const reimport = (match as any).__reimport === true;
          await this.noterProvenance(match, reimport, acteur);
          results.push({
            fichier: pr.originalname,
            ok: true,
            statut: reimport ? "mis_a_jour" : "importe",
            reimport,
            matchId: match.id,
            numeroFmi: match.numeroFmi,
            resume: this.resume(match),
            avertissements: rapport.avertissements,
          });
        } catch (e: any) {
          results.push({
            fichier: pr.originalname,
            ok: false,
            statut: "echec",
            code: e instanceof BadRequestException ? "fmi_invalide" : "erreur_interne",
            erreur: e.message,
            avertissements: rapport.avertissements,
          });
        }
      }

      // Phase 4 : une seule reconstruction a la fin. Son echec ne doit pas
      // masquer le rapport : les matchs sont deja en base.
      let derive: { joueurs?: number; classement?: number; erreur?: string };
      try {
        derive = await this.derivation.rebuildAll();
      } catch (e: any) {
        this.log.error(`Reconstruction effectifs/classement echouee apres import : ${e.message}`);
        derive = { erreur: e.message };
      }
      return { results, derive };
    });

    const importes = results.filter((r) => r.statut === "importe").length;
    const misAJour = results.filter((r) => r.statut === "mis_a_jour").length;
    const echecs = results.filter((r) => r.statut === "echec").length;
    return {
      ok: echecs === 0 && !derive.erreur,
      // `importes` = feuilles traitees avec succes (nouvelles + mises a jour),
      // nom historique lu par l'ecran d'import.
      importes: importes + misAJour,
      nouveaux: importes,
      mis_a_jour: misAJour,
      echecs,
      avec_avertissements: results.filter((r) => r.avertissements.length > 0).length,
      total: files.length,
      derive,
      resultats: results,
    };
  }
}

/** Rapport d'import d'une feuille dans un lot. */
interface RapportFichierFmi {
  fichier: string;
  ok: boolean;
  statut: "importe" | "mis_a_jour" | "echec";
  code?: "parse_impossible" | "fmi_invalide" | "erreur_interne";
  erreur?: string;
  reimport?: boolean;
  matchId?: string;
  numeroFmi?: string;
  resume?: { score: string; titulaires: number; evenements: number };
  avertissements: string[];
}
