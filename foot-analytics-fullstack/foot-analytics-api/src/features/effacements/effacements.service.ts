// src/features/effacements/effacements.service.ts
//
// Liste de suppression : apres l'effacement d'un joueur, une nouvelle importation de la meme feuille de match ne doit pas
// rapporter son nom. A l'ecriture des feuilles (compositions, evenements), les lignes qui designent une personne effacee sont
// neutralisees (« Anonyme », sans prenom ni licence), exactement comme l'effacement l'a fait. Des empreintes seulement : voir
// effacement-joueur.entity.ts.

import { createHmac, randomUUID } from "node:crypto";

import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";

import { cleNom } from "@/features/acces/mineurs";
import { cleFeuille, NOM_ANONYME } from "@/features/conservation/conservation";

import { EffacementJoueur } from "./effacement-joueur.entity";

/** Cle de calcul des empreintes : propre au serveur, jamais dans le code. Sans elle, une liste de noms permettrait de retrouver une personne effacee. */
export const LONGUEUR_MIN_CLE = 32;
export function cleDEmpreinte(env: Record<string, string | undefined> = process.env): string {
  const dediee = env.ERASURE_HASH_KEY;
  if (env.NODE_ENV === "production") {
    // En production, une cle dediee et longue est obligatoire : la meme que le jeton changerait a chaque rotation du secret JWT
    // (et les marqueurs ne seraient plus reconnus), et une valeur de developpement rendrait les empreintes devinables.
    if (!dediee || dediee.length < LONGUEUR_MIN_CLE)
      throw new Error(`ERASURE_HASH_KEY est obligatoire en production (au moins ${LONGUEUR_MIN_CLE} caractères).`);
    return dediee;
  }
  return dediee || env.JWT_SECRET || "dev-erasure-key";
}
const cle = (): string => cleDEmpreinte();

export const empreinte = (valeur: string): string => createHmac("sha256", cle()).update(valeur).digest("hex");

const normLicence = (l: string | null | undefined): string => (l ?? "").trim().toUpperCase();

export interface PersonneEffacee {
  clubId: string | null;
  licence: string | null;
  nom: string | null;
  prenom: string | null;
}

interface LigneCompo {
  nom?: string | null;
  prenom?: string | null;
  licence?: string | null;
  cote?: string | null;
}
interface LigneEvenement {
  joueur?: string | null;
  joueur2?: string | null;
  motif?: string | null;
  equipe?: string | null;
}

export interface BilanNeutralisation {
  compositions: number;
  evenements: number;
}

@Injectable()
export class EffacementsService {
  constructor(@InjectRepository(EffacementJoueur) private repo: Repository<EffacementJoueur>) {
    cle(); // refuse de demarrer en production sans cle valide
  }

  /** Les empreintes a retenir pour une personne : licence, nom (club + nom + prenom) et noms d'evenement. */
  empreintesDe(p: PersonneEffacee): { type: string; empreinte: string }[] {
    const sortie: { type: string; empreinte: string }[] = [];
    const lic = normLicence(p.licence);
    if (lic) sortie.push({ type: "licence", empreinte: empreinte(`licence|${lic}`) });
    if (p.clubId && p.nom && p.nom !== NOM_ANONYME) {
      // Avec licence : seules les lignes sans licence se reconnaissent au nom (une licence differente = un homonyme).
      const type = lic ? "nom" : "nom-tous";
      sortie.push({ type, empreinte: empreinte(`${type}|${cleFeuille(p.clubId, p.nom, p.prenom)}`) });
      for (const ecrit of [`${p.nom} ${p.prenom ?? ""}`, `${p.prenom ?? ""} ${p.nom}`]) {
        sortie.push({ type: "evenement", empreinte: empreinte(`evenement|${p.clubId}|${cleNom(ecrit)}`) });
      }
    }
    return sortie;
  }

  /** Retient une personne effacee. Idempotent. Renvoie le nombre de marqueurs ajoutes. */
  async enregistrer(p: PersonneEffacee, maintenant = new Date()): Promise<number> {
    const voulues = this.empreintesDe(p);
    if (voulues.length === 0) return 0;
    const deja = new Set((await this.repo.find({ where: { empreinte: In(voulues.map((v) => v.empreinte)) } })).map((e) => e.empreinte));
    let ajoutes = 0;
    for (const v of voulues.filter((x) => !deja.has(x.empreinte))) {
      try {
        await this.repo.insert(this.repo.create({ id: randomUUID(), ...v, creeLe: maintenant.toISOString() }));
        ajoutes++;
      } catch (e) {
        // Deux effacements en meme temps : l'autre a deja pose ce marqueur (index unique), c'est le resultat voulu.
        if (!/unique|duplicate/i.test((e as Error).message)) throw e;
      }
    }
    return ajoutes;
  }

  /**
   * Neutralise, sur place, les lignes d'un match qui designent une personne effacee. `clubDom` et `clubExt` disent a quel club
   * appartient chaque cote. Ne fait rien (et ne coute rien) tant qu'aucun marqueur n'existe.
   */
  async neutraliser(
    match: { clubDom?: string | null; clubExt?: string | null },
    compositions: LigneCompo[] | undefined,
    evenements: LigneEvenement[] | undefined,
  ): Promise<BilanNeutralisation> {
    const bilan: BilanNeutralisation = { compositions: 0, evenements: 0 };
    const clubDe = (cote: string | null | undefined) => (cote === "dom" ? match.clubDom : cote === "ext" ? match.clubExt : null) ?? null;
    const voulues: string[] = [];
    const lignes: { ligne: LigneCompo; licence: string; nom: string; nomTous: string }[] = [];
    for (const c of compositions ?? []) {
      const lic = normLicence(c.licence);
      const club = clubDe(c.cote);
      const eLic = lic ? empreinte(`licence|${lic}`) : "";
      const eNom = club && c.nom ? empreinte(`nom|${cleFeuille(club, c.nom, c.prenom)}`) : "";
      const eNomTous = club && c.nom ? empreinte(`nom-tous|${cleFeuille(club, c.nom, c.prenom)}`) : "";
      if (eNomTous) voulues.push(eNomTous);
      if (eLic) voulues.push(eLic);
      if (eNom) voulues.push(eNom);
      lignes.push({ ligne: c, licence: eLic, nom: eNom, nomTous: eNomTous });
    }
    const evts: { ligne: LigneEvenement; joueur: string; joueur2: string }[] = [];
    for (const e of evenements ?? []) {
      const club = clubDe(e.equipe);
      const h = (s: string | null | undefined) => (club && s ? empreinte(`evenement|${club}|${cleNom(s)}`) : "");
      const x = { ligne: e, joueur: h(e.joueur), joueur2: h(e.joueur2) };
      if (x.joueur) voulues.push(x.joueur);
      if (x.joueur2) voulues.push(x.joueur2);
      evts.push(x);
    }
    if (voulues.length === 0) return bilan;
    const trouves = new Map((await this.repo.find({ where: { empreinte: In([...new Set(voulues)]) } })).map((e) => [e.empreinte, e.type]));
    if (trouves.size === 0) return bilan;

    for (const { ligne, licence, nom, nomTous } of lignes) {
      const parLicence = !!licence && trouves.get(licence) === "licence";
      // Un nom reconnu : toujours si la personne n'avait pas de licence ; sinon seulement sur une ligne sans licence.
      const parNom = (!!nomTous && trouves.has(nomTous)) || (!licence && !!nom && trouves.has(nom));
      if (parLicence || parNom) {
        ligne.nom = NOM_ANONYME;
        ligne.prenom = null;
        ligne.licence = null;
        bilan.compositions++;
      }
    }
    for (const { ligne, joueur, joueur2 } of evts) {
      let touche = false;
      if (joueur && trouves.get(joueur) === "evenement") {
        ligne.joueur = NOM_ANONYME;
        ligne.motif = null;
        touche = true;
      }
      if (joueur2 && trouves.get(joueur2) === "evenement") {
        ligne.joueur2 = null;
        touche = true;
      }
      if (touche) bilan.evenements++;
    }
    return bilan;
  }

  /** Supprime les marqueurs plus anciens que `avant` (ISO). Renvoie leur nombre. */
  async purger(avant: string): Promise<number> {
    const vieux = await this.repo.createQueryBuilder("e").where("e.cree_le < :avant", { avant }).getMany();
    if (vieux.length) await this.repo.delete({ id: In(vieux.map((v) => v.id)) });
    return vieux.length;
  }

  async compterAvant(avant: string): Promise<number> {
    return this.repo.createQueryBuilder("e").where("e.cree_le < :avant", { avant }).getCount();
  }

  async compter(): Promise<number> {
    return this.repo.count();
  }
}
