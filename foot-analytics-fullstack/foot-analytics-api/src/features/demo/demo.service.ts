// src/features/demo/demo.service.ts
//
// Remplit et remet a zero le club de demonstration. Ce service n'existe qu'en MODE_DEMO, ou la base est en memoire : il vide les tables sans
// jamais pouvoir atteindre une vraie base. Il le reverifie avant d'ecrire (voir exigerBaseEnMemoire).

import { ForbiddenException, Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { DataSource, EntityManager, EntityTarget, In, IsNull, Not, ObjectLiteral } from "typeorm";

import { ALL_ENTITIES } from "@/database/entities";
import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { AuthService, buildLogin } from "@/features/auth/auth.service";
import { Session } from "@/features/auth/session.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { Club } from "@/features/clubs/club.entity";
import { DerivationService } from "@/features/derivation/derivation.service";
import { Direct } from "@/features/direct/direct.entity";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { Entrainement } from "@/features/entrainements/entrainement.entity";
import { Equipe } from "@/features/equipes/equipe.entity";
import { Exercice } from "@/features/exercices/exercice.entity";
import { FmiService } from "@/features/fmi/fmi.service";
import { IaEntrainement } from "@/features/ia/ia-entrainement.entity";
import { IaModele } from "@/features/ia/ia-modele.entity";
import { IaReglage } from "@/features/ia/ia-reglage.entity";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Match } from "@/features/matchs/match.entity";
import { PlanningEquipe } from "@/features/planning-equipe/planning-equipe.entity";
import { SeancePlanifiee } from "@/features/planning-seances/seance-planifiee.entity";
import { Saison } from "@/features/saisons/saison.entity";
import { SaisonsService } from "@/features/saisons/saisons.service";
import { Tactique } from "@/features/tactiques/tactique.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";

import { ADVERSAIRE_DEMO, CLUB_DEMO, CLUBS_DEMO, COMPTES_DEMO, EFFECTIF_VALDOISE, POULES_DEMO, PROCHAIN_MATCH_DEMO } from "./donnees-demo";
import { FeuilleDemo, licenceDemo, saisonDemo, SaisonDemo, tirage } from "./feuilles-demo";
import { pdfFeuilleDemo } from "./pdf-demo";

const JOUR = 86_400_000;
const iso = (ts: number) => new Date(ts).toISOString().slice(0, 10);

/** Gardes a la remise a zero : la session du presentateur, et ce que l'application ecrit elle-meme au demarrage. */
const GARDEES: EntityTarget<ObjectLiteral>[] = [Utilisateur, Session, Exercice, IaModele, IaEntrainement, IaReglage];

@Injectable()
export class DemoService implements OnApplicationBootstrap {
  private readonly log = new Logger("Demo");
  private saison: SaisonDemo | null = null;
  private readonly motDePasse = process.env.DEMO_MOT_DE_PASSE?.trim() || randomBytes(9).toString("base64url");

  constructor(
    private readonly ds: DataSource,
    private readonly fmi: FmiService,
    private readonly derivation: DerivationService,
    private readonly saisons: SaisonsService,
    private readonly auth: AuthService,
  ) {}

  async onApplicationBootstrap() {
    await this.reinitialiser();
    if (!process.env.DEMO_MOT_DE_PASSE?.trim())
      this.log.warn(
        `DEMO_MOT_DE_PASSE absent : connexion avec ${buildLogin(COMPTES_DEMO[0].prenom, COMPTES_DEMO[0].nom)} et le mot de passe ${this.motDePasse}`,
      );
  }

  private enCours: Promise<{ ok: true; matchs: number }> | null = null;

  /** Remet le club dans son etat de depart ; une demande pendant qu'une autre tourne la rejoint. */
  reinitialiser(maintenant = new Date()): Promise<{ ok: true; matchs: number }> {
    this.enCours ??= this.refaire(maintenant).finally(() => (this.enCours = null));
    return this.enCours;
  }

  private async refaire(maintenant: Date) {
    this.exigerBaseEnMemoire();
    const debut = Date.now();
    await this.vider();
    this.saison = saisonDemo(maintenant);
    await this.remplir(this.saison, maintenant);
    this.log.log(`Club de demonstration pret : ${this.saison.feuilles.length} feuilles importees en ${Date.now() - debut} ms.`);
    return { ok: true as const, matchs: this.saison.feuilles.length };
  }

  private exigerBaseEnMemoire() {
    const o = this.ds.options as { type: string; location?: string; autoSave?: boolean };
    if (o.type !== "sqljs" || o.location || o.autoSave) throw new Error("Le mode demonstration exige une base en memoire.");
  }

  private async vider() {
    await this.ds.query("PRAGMA foreign_keys = OFF");
    try {
      for (const e of ALL_ENTITIES) if (!GARDEES.includes(e)) await this.ds.getRepository(e as EntityTarget<ObjectLiteral>).clear();
      await this.ds.getRepository(Exercice).delete({ clubId: Not(IsNull()) });
      await this.ds.getRepository(Utilisateur).delete({ id: Not(In(COMPTES_DEMO.map((c) => c.id))) });
    } finally {
      await this.ds.query("PRAGMA foreign_keys = ON");
    }
  }

  private async remplir(s: SaisonDemo, maintenant: Date) {
    const em = this.ds.manager;
    await em.save(CLUBS_DEMO.map((c) => em.create(Club, { ...c, couleursSource: "manuel" })));
    const saison = await this.saisons.ensureForDate(s.aImporter.date);
    await em.update(Saison, { id: saison!.id }, { actif: true });

    for (const f of s.feuilles) await this.fmi.importParsed(f);
    const equipes = await this.equipesDeValdoise(em);
    await this.programmer(em, s, saison!.id, equipes);
    await this.derivation.rebuildAll();
    await this.dispositifs(em);

    const effectif = await this.effectif(em, equipes.S1);
    await this.rattacher(em, equipes);
    await this.fiches(em, effectif);
    await this.semaines(em, equipes.S1, effectif, maintenant);
    await this.medical(em, effectif, maintenant);
    await this.jeuSaisi(em, s, equipes.S1, effectif);
    await this.composition(em, equipes.S1, effectif);
    await this.derivation.recomputeJoueurs(); // seances et indisponibilites entrent dans la charge et la fatigue
    await this.comptes(em, equipes);
    await em.clear(JournalAudit);
  }

  private async equipesDeValdoise(em: EntityManager): Promise<Record<"S1" | "S2" | "U17", string>> {
    const equipes = await em.find(Equipe, { where: { clubId: CLUB_DEMO.id } });
    const id = (code: string) => equipes.find((e) => e.competitionLibelle === POULES_DEMO.find((p) => p.code === code)!.competition)!.id;
    return { S1: id("S1"), S2: id("S2"), U17: id("U17") };
  }

  /** Les matchs a venir, et celui de dimanche dernier dont la feuille reste a importer. */
  private async programmer(em: EntityManager, s: SaisonDemo, saisonId: string, equipes: Record<string, string>) {
    const toutes = await em.find(Equipe);
    const equipeDe = (clubId: string, competition: string) =>
      toutes.find((e) => e.clubId === clubId && e.competitionLibelle === competition)?.id ?? null;
    const f = s.aImporter;
    const indice = (numero: string) => CLUBS_DEMO.findIndex((c) => c.numeroFff === numero);
    const prevus = [
      ...s.programme,
      {
        poule: "S1" as const,
        journee: +f.journee,
        date: f.date.split("/").reverse().join("-"),
        heure: f.heure,
        dom: indice(f.club_recevant_id),
        ext: indice(f.club_visiteur_id),
      },
    ];
    const prochain = s.programme.find((p) => p.poule === "S1");
    for (const p of prevus) {
      const poule = POULES_DEMO.find((x) => x.code === p.poule)!;
      const [dom, ext] = [CLUBS_DEMO[p.dom], CLUBS_DEMO[p.ext]];
      await em.save(
        em.create(Match, {
          ...(p === prochain ? { id: PROCHAIN_MATCH_DEMO } : {}),
          journee: String(p.journee),
          date: p.date,
          heure: p.heure,
          competition: poule.competition,
          poule: poule.poule,
          clubDom: dom.id,
          clubExt: ext.id,
          equipeDomId: p.dom === 0 ? equipes[p.poule] : equipeDe(dom.id, poule.competition),
          equipeExtId: p.ext === 0 ? equipes[p.poule] : equipeDe(ext.id, poule.competition),
          saisonId,
          statut: "prevu",
        } as Partial<Match>),
      );
    }
  }

  /** Les dispositifs, que la feuille ne donne pas : releves par le staff pour la poule de Valdoise 1. */
  private async dispositifs(em: EntityManager) {
    const habituel: Record<string, string> = { "demo-val": "4-3-3", "demo-esl": "4-2-3-1", "demo-aph": "4-4-2", "demo-fcp": "3-5-2" };
    for (const m of await em.find(Match, { where: { statut: "joue", competition: POULES_DEMO[0].competition } }))
      await em.update(Match, m.id, {
        formationDom: habituel[m.clubDom] ?? "4-4-2",
        formationExt: habituel[m.clubExt] ?? "4-4-2",
        dispositifsSaisis: true,
      });
  }

  /** L'effectif de Valdoise 1, par numero habituel. Qui n'a encore joue aucun match est ajoute, comme le ferait un club. */
  private async effectif(em: EntityManager, equipeId: string): Promise<Map<number, Joueur>> {
    const connus = await em.find(Joueur, { where: { clubId: CLUB_DEMO.id } });
    const effectif = new Map<number, Joueur>();
    for (const [numero, nom, prenom] of EFFECTIF_VALDOISE) {
      const fiche =
        connus.find((j) => j.nom === nom.toUpperCase() && j.prenom === prenom) ??
        (await em.save(
          em.create(Joueur, {
            nom: nom.toUpperCase(),
            prenom,
            licence: licenceDemo(1, 0, numero),
            clubId: CLUB_DEMO.id,
            equipesAttachees: [equipeId],
            poste: numero === 16 ? "Gardien" : undefined,
            numeroFavori: numero,
          }),
        ));
      effectif.set(numero, fiche);
    }
    return effectif;
  }

  /** Chaque joueur de Valdoise est rattache a son equipe, comme le fait un staff : le suivi medical en depend. */
  private async rattacher(em: EntityManager, equipes: Record<string, string>) {
    for (const j of await em.find(Joueur, { where: { clubId: CLUB_DEMO.id } })) {
      const poule = POULES_DEMO.findIndex((_, rang) => j.licence?.startsWith(licenceDemo(rang + 1, 0, 0).slice(0, 5)));
      if (poule >= 0) await em.update(Joueur, j.id, { equipesAttachees: [equipes[POULES_DEMO[poule].code]] });
    }
  }

  private async fiches(em: EntityManager, effectif: Map<number, Joueur>) {
    for (const [numero, , , annee, piedFort, tailleCm] of EFFECTIF_VALDOISE) {
      const statut = { 6: "Mutation", 10: "Mutation", 13: "Mutation hors delai" }[numero] ?? "Pas mutation";
      await em.update(Joueur, effectif.get(numero)!.id, {
        dateNaissance: `${annee}-${String((numero % 12) + 1).padStart(2, "0")}-${String(((numero * 7) % 27) + 1).padStart(2, "0")}`,
        piedFort,
        tailleCm,
        poidsKg: tailleCm - 105 + (numero % 5),
        statutMutation: statut,
        statutMutationSaisi: true,
      });
    }
  }

  /** Mardi et jeudi depuis six semaines, puis les deux seances a venir preparees avec la bibliotheque d'exercices. */
  private async semaines(em: EntityManager, equipeId: string, effectif: Map<number, Joueur>, maintenant: Date) {
    const alea = tirage(4242);
    const auj = Date.parse(iso(maintenant.getTime()));
    const themes = ["Sortie de balle", "Pressing haut", "Jeu entre les lignes", "Centres et finition", "Transitions", "Bloc médian"];
    let n = 0;
    for (let ts = auj - 42 * JOUR; ts < auj; ts += JOUR) {
      const jour = new Date(ts).getUTCDay();
      if (jour !== 2 && jour !== 4) continue;
      const presents = [...effectif]
        .filter(([numero]) => (numero === 14 && ts > auj - 16 * JOUR ? false : alea() < 0.86))
        .map(([, j]) => j.id);
      const intensite = jour === 2 ? 7 : 5;
      await em.save(
        em.create(Entrainement, {
          equipeId,
          date: iso(ts),
          jour: jour === 2 ? "Mardi" : "Jeudi",
          heure: "19:30",
          type: jour === 2 ? "Physique" : "Tactique",
          theme: themes[n++ % themes.length],
          dureeMin: 90,
          intensite,
          charge: 90 * intensite,
          terrain: "Stade municipal",
          presents: presents.length,
          total: effectif.size,
          joueursPresents: presents,
        }),
      );
    }
    // Lundi = 0 : mardi et jeudi.
    await em.save(em.create(PlanningEquipe, { equipeId, jours: [1, 3], heure: "19:30" }));
    const prochaine = (jour: number) =>
      iso(auj + (((jour - new Date(auj).getUTCDay() + 7) % 7) + (jour === new Date(auj).getUTCDay() ? 7 : 0)) * JOUR);
    const seance = (date: string, objectif: string, exercices: string[]) =>
      em.save(
        em.create(SeancePlanifiee, {
          equipeId,
          date,
          heure: "19:30",
          dureePrevueMin: 90,
          objectif,
          blocs: exercices.map((e) => ({ exerciceId: `exemple-${e}` })),
          simultane: false,
        }),
      );
    await seance(prochaine(2), "Ressortir proprement face à un pressing haut", [
      "echauffement-carre",
      "rondo-5v2",
      "sortie-de-balle",
      "jeu-reduit-4v4",
      "retour-calme",
    ]);
    await seance(prochaine(4), "Presser en fin de match, là où Sud-Lac recule", [
      "echauffement-carre",
      "pressing-haut",
      "transition-3v2",
      "fin-de-match",
      "retour-calme",
    ]);
  }

  private async medical(em: EntityManager, effectif: Map<number, Joueur>, maintenant: Date) {
    const j = (d: number) => iso(maintenant.getTime() + d * JOUR);
    const blessure = (numero: number, localisation: string, debut: number, retour: number | null, statut: string) =>
      em.create(Blessure, {
        joueurId: effectif.get(numero)!.id,
        clubId: CLUB_DEMO.id,
        localisation,
        dateDebut: j(debut),
        // La date de retour ne se remplit qu'une fois le joueur retabli.
        retourEstime: retour === null ? undefined : j(retour),
        statut,
      });
    await em.save([
      blessure(14, "Cuisse droite", -16, null, "Indisponible"),
      blessure(15, "Cheville gauche", -24, null, "Reprise"),
      blessure(2, "Genou droit", -60, -38, "Retabli"),
    ]);
  }

  /** Trois matchs saisis en direct (tirs, corners, fautes, changements) et l'apres-match du dernier : de quoi montrer les analyses. */
  private async jeuSaisi(em: EntityManager, s: SaisonDemo, equipeId: string, effectif: Map<number, Joueur>) {
    const parLicence = new Map([...effectif.values()].map((j) => [j.licence, j]));
    const feuilles = s.feuilles
      .filter((f) => f.poule === POULES_DEMO[0].poule && [f.club_recevant_id, f.club_visiteur_id].includes(CLUB_DEMO.numeroFff))
      .slice(-3);
    for (const [rang, f] of feuilles.entries()) {
      const match = (await em.findOne(Match, { where: { numeroFmi: f.numero_match } }))!;
      const nous = f.club_recevant_id === CLUB_DEMO.numeroFff ? "dom" : "ext";
      await this.saisirMatch(em, f, match, nous, parLicence, tirage(900 + rang));
      const compo = nous === "dom" ? f.compo_recevante : f.compo_visiteuse;
      const id = (licence: string) => parLicence.get(licence)!.id;
      const onze = [1, 3, 5, 4, 2, 7, 8, 6, 11, 9, 10].map((n) => compo.find((x) => x.titulaire && x.numero === n)!);
      await em.save(
        em.create(Tactique, {
          equipeId,
          matchId: match.id,
          formation: "4-3-3",
          titulaires: onze.map((x) => id(x.licence)),
          remplacants: compo.filter((x) => !x.titulaire).map((x) => id(x.licence)),
          numeros: Object.fromEntries(compo.map((x) => [id(x.licence), x.numero])),
          capitaineId: id(compo.find((x) => x.capitaine)!.licence),
          notes: null,
        }),
      );
      if (rang < feuilles.length - 1) continue;
      const alea = tirage(77);
      await em.save(
        compo.slice(0, 13).map((x) =>
          em.create(NoteJoueurMatch, {
            id: `${match.id}:${id(x.licence)}`,
            matchId: match.id,
            joueurId: id(x.licence),
            clubId: CLUB_DEMO.id,
            note: 5 + Math.round(alea() * 6) / 2,
            commentaire: null,
          }),
        ),
      );
      await em.save(
        em.create(BilanMatch, {
          id: `${match.id}:${CLUB_DEMO.id}`,
          matchId: match.id,
          clubId: CLUB_DEMO.id,
          positifs: "Bonne sortie de balle, beaucoup de situations sur le côté droit.",
          aTravailler: "Replacement après les corners offensifs.",
          bilan: "Match maîtrisé. Garder la même intensité après l'heure de jeu.",
        }),
      );
    }
  }

  private async saisirMatch(
    em: EntityManager,
    f: FeuilleDemo,
    match: Match,
    nous: "dom" | "ext",
    fiches: Map<string, Joueur>,
    alea: () => number,
  ) {
    const eux = nous === "dom" ? "ext" : "dom";
    const compo = { dom: f.compo_recevante, ext: f.compo_visiteuse };
    const evs: Partial<EvenementDirect>[] = [];
    const ajouter = (cote: "dom" | "ext", type: string, minute: number, licence: string | null, extra: Partial<EvenementDirect> = {}) => {
      const j = licence ? compo[cote].find((x) => x.licence === licence)! : null;
      evs.push({
        id: `demo-${f.numero_match}-${evs.length}`,
        matchId: match.id,
        cote,
        type,
        periode: minute > 45 ? 2 : 1,
        minute,
        resultat: null,
        joueurNumero: j?.numero ?? null,
        // Un adversaire n'a que son numero, comme dans une vraie saisie.
        joueurNom: cote === nous && j ? j.nom : null,
        joueurId: cote === nous && licence ? fiches.get(licence)!.id : null,
        contextes: [],
        ...extra,
      });
    };
    const position = (pres: boolean): Partial<EvenementDirect> => {
      const posX = +(pres ? 0.86 + alea() * 0.09 : 0.72 + alea() * 0.2).toFixed(3);
      const posY = +(pres ? 0.36 + alea() * 0.28 : 0.2 + alea() * 0.6).toFixed(3);
      return { posX, posY, zoneTier: 0, zoneCouloir: Math.min(4, Math.floor(posY * 5)) };
    };
    const contextes = ["Attaque placée", "Contre-attaque", "Centre", "Coup de pied arrêté"];
    for (const b of f.buteurs) {
      const cote = compo.dom.some((x) => x.licence === b.licence) ? "dom" : "ext";
      const passeur = compo[cote].find((x) => `${x.nom} ${x.prenom}` === b.passeur);
      ajouter(cote, "tir", b.minute, b.licence, {
        resultat: "but",
        ...position(true),
        zoneCadre: Math.floor(alea() * 6),
        contextes: [contextes[Math.floor(alea() * contextes.length)]],
        ...(passeur && cote === nous
          ? { joueur2Numero: passeur.numero, joueur2Nom: passeur.nom, joueur2Id: fiches.get(passeur.licence)!.id }
          : passeur
            ? { joueur2Numero: passeur.numero }
            : {}),
      });
    }
    for (const [cote, tirs] of [
      [nous, 10],
      [eux, 7],
    ] as const)
      for (let i = 0; i < tirs; i++) {
        const tireur = compo[cote][[8, 9, 10, 6, 7, 8][Math.floor(alea() * 6)]];
        ajouter(cote, "tir", 4 + Math.floor(alea() * 85), tireur.licence, {
          resultat: ["cadre", "non_cadre", "contre", "cadre", "non_cadre"][Math.floor(alea() * 5)],
          ...position(alea() < 0.35),
          contextes: [contextes[Math.floor(alea() * contextes.length)]],
        });
      }
    for (const cote of [nous, eux] as const) {
      for (let i = 0; i < 4; i++) ajouter(cote, "corner", 6 + Math.floor(alea() * 82), null);
      for (let i = 0; i < 7; i++)
        ajouter(cote, "faute", 3 + Math.floor(alea() * 86), compo[cote][1 + Math.floor(alea() * 10)].licence, {
          zoneTier: 1,
          zoneCouloir: Math.floor(alea() * 5),
        });
    }
    for (const c of f.cartons)
      ajouter(compo.dom.some((x) => x.licence === c.licence) ? "dom" : "ext", `carton_${c.couleur}`, c.minute, c.licence);
    for (const r of f.remplacements) {
      const cote = r.equipe === "recevante" ? "dom" : "ext";
      const entrant = compo[cote].find((x) => x.licence === r.entrant_licence)!;
      ajouter(cote, "remplacement", r.minute, r.sortant_licence, {
        joueur2Numero: entrant.numero,
        joueur2Nom: cote === nous ? entrant.nom : null,
        joueur2Id: cote === nous ? fiches.get(entrant.licence)!.id : null,
      });
    }
    await em.save(
      evs.map((e) => em.create(EvenementDirect, e)),
      { chunk: 50 },
    );
    await em.save(
      em.create(Direct, {
        matchId: match.id,
        statut: "termine",
        periode: 2,
        accumuleMs: 45 * 60_000,
        demarreLe: null,
        dureePeriodeMin: 45,
      }),
    );
  }

  /** Le onze prevu contre Sud-Lac : le plan courant, et l'avant-match deja fait pour ouvrir le direct sans attendre. */
  private async composition(em: EntityManager, equipeId: string, effectif: Map<number, Joueur>) {
    const id = (n: number) => effectif.get(n)!.id;
    const plan = {
      equipeId,
      formation: "4-3-3",
      titulaires: [1, 3, 5, 4, 2, 7, 8, 6, 11, 9, 10].map(id),
      remplacants: [12, 13, 16, 17, 18].map(id),
      numeros: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 16, 17, 18].map((n) => [id(n), n])),
      capitaineId: id(4),
      notes: "Presser haut après la 60e : Sud-Lac recule en fin de match.",
    };
    await em.save([em.create(Tactique, { ...plan, matchId: null }), em.create(Tactique, { ...plan, matchId: PROCHAIN_MATCH_DEMO })]);
  }

  private async comptes(em: EntityManager, equipes: Record<string, string>) {
    const passwordHash = await AuthService.hash(this.motDePasse);
    await em.save(
      COMPTES_DEMO.map((c) =>
        em.create(Utilisateur, {
          id: c.id,
          login: buildLogin(c.prenom, c.nom),
          prenom: c.prenom,
          nom: c.nom,
          role: c.role,
          passwordHash,
          mustChangePassword: false,
          clubId: CLUB_DEMO.id,
          equipeIds: c.equipe ? [equipes[c.equipe]] : [],
          toutesSaisons: true,
          desactiveLe: null,
          echecsConnexion: 0,
          verrouilleJusqua: null,
          derniereActivite: new Date().toISOString(),
        }),
      ),
    );
  }

  /** Ce dont le fil du rendez-vous a besoin pour ses liens. */
  async reperes() {
    const importee = !!this.saison && (await this.ds.getRepository(Match).existsBy({ numeroFmi: this.saison.aImporter.numero_match }));
    return { feuilleImportee: importee, prochainMatchId: PROCHAIN_MATCH_DEMO, adversaireId: ADVERSAIRE_DEMO.id };
  }

  feuille(): Buffer {
    return pdfFeuilleDemo((this.saison ?? saisonDemo(new Date())).aImporter);
  }

  /** Ouvre une session comme referent ou educateur, sans mot de passe : reserve a qui est deja connecte a la demonstration. */
  async changerDeRole(compteId: string, role: "referent" | "educateur") {
    if (!COMPTES_DEMO.some((c) => c.id === compteId)) throw new ForbiddenException("Compte hors de la démonstration.");
    const cible = await this.ds.getRepository(Utilisateur).findOneByOrFail({ id: `demo-${role}` });
    return this.auth.ouvrirSession(cible);
  }
}
