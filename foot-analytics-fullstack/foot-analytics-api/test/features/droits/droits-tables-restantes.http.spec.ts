// Droits des personnes : les tables qui n'etaient pas couvertes (#104) : anciens clubs, textes libres (bilans, observations,
// rapports de scouting), contenu ecrit par un compte.

import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { ObservationAdversaire } from "@/features/apres-match/observation-adversaire.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { DemandeDroit } from "@/features/demandes-droits/demande-droit.entity";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { RapportScouting } from "@/features/scouting/rapport-scouting.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

describe("droits des personnes : tables restantes (HTTP)", () => {
  let t: AppTest;
  let m: Monde;
  let admin: { jeton: string; user: Utilisateur };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    admin = await t.compte({ login: "ADROITS2", role: "admin" });
  });
  afterAll(() => t.fermer());

  it("un joueur : ses lignes et evenements dans les matchs de ses anciens clubs, ses textes libres et les rapports de scouting", async () => {
    const { f, ds } = t;
    // Le joueur est a OL Sud (club actuel) ; il a joue l'an dernier a Mions, ou sa licence figure sur la feuille.
    const j = await f.joueur({ nom: "ANCIENNE", prenom: "Rose", clubId: m.ol.id, licence: "LICANC1" } as any);
    ids.joueur = j.id;
    const vieux = await f.match({
      clubDom: m.mions.id,
      clubExt: m.ol.id,
      saisonId: m.s26.id,
      date: "2025-03-01",
      scoreDom: 1,
      scoreExt: 0,
    } as any);
    ids.vieuxMatch = vieux.id;
    ids.compoAncien = (await f.compo({ matchId: vieux.id, cote: "dom", nom: "ANCIENNE", prenom: "Rose", licence: "LICANC1" })).id;
    ids.evtAncien = (await f.evenement({ matchId: vieux.id, type: "but", joueur: "Rose ANCIENNE", equipe: "dom" })).id;
    // Une homonyme d'un autre club, avec une autre licence : jamais touchee.
    ids.homonyme = (await f.compo({ matchId: vieux.id, cote: "ext", nom: "ANCIENNE", prenom: "Rose", licence: "LICAUTRE9" })).id;

    // Une homonyme sans licence dans un AUTRE match de l'ancien club (sans sa licence) : jamais prise.
    const autreMatch = await f.match({
      clubDom: m.mions.id,
      clubExt: m.ol.id,
      saisonId: m.s26.id,
      date: "2024-03-01",
      scoreDom: 0,
      scoreExt: 0,
    } as any);
    ids.homonymeAutreMatch = (await f.compo({ matchId: autreMatch.id, cote: "dom", nom: "ANCIENNE", prenom: "Rose" })).id;

    // Textes libres : un bilan, une observation (match de son ancien club), des rapports de scouting.
    await ds.getRepository(BilanMatch).insert({
      id: "bilan-r",
      matchId: vieux.id,
      clubId: m.mions.id,
      positifs: "Rose Ancienne a tres bien presse",
      aTravailler: "RAS",
      bilan: null,
      auteurId: null,
    } as any);
    ids.bilan = "bilan-r";
    await ds.getRepository(ObservationAdversaire).insert({
      id: "obs-r",
      matchId: vieux.id,
      clubId: m.mions.id,
      adversaireId: m.ol.id,
      valeurs: { jeu: { commentaire: "ANCIENNE Rose est le danger" }, autre: { n: 3 } },
      auteurId: null,
    } as any);
    ids.obs = "obs-r";
    await ds.getRepository(RapportScouting).insert({
      id: "rap-r",
      clubId: m.mions.id,
      equipeNom: "OL Sud",
      commentaires: "Surveiller Rose Ancienne",
      capitaine: "Rose ANCIENNE",
      joueursSuspendus: ["Rose Ancienne", "Autre Joueur"],
      joueursCles: ["Rose Ancienne"],
      forces: ["pressing"],
      faiblesses: [],
      resultats: [{ texte: "buteuse : ANCIENNE Rose" }],
      dernier11: [
        { nom: "Rose Ancienne", numero: 9 },
        { nom: "Zoe Voisine", numero: 10 },
      ],
    } as any);
    ids.rapport = "rap-r";
    // Une note commentee d'un autre joueur qui ne cite pas Rose : intacte.
    await ds.getRepository(RapportScouting).insert({
      id: "rap-autre",
      clubId: m.mions.id,
      equipeNom: "Autre",
      commentaires: "RAS",
      capitaine: "Zoe Voisine",
      joueursSuspendus: [],
      joueursCles: [],
      forces: [],
      faiblesses: [],
      resultats: [],
      dernier11: [],
    } as any);
  });

  it("l'apercu et l'export comptent les anciens clubs et les textes libres, sans en donner le contenu", async () => {
    const a = t.appel(admin);
    const apercu = await a("POST", `/droits/joueurs/${ids.joueur}/effacement`, { simulation: true });
    expect(apercu.corps.bilan).toMatchObject({
      lignesDeFeuillesDeMatch: 1,
      evenementsDeFeuillesDeMatch: 1,
      bilansEtObservationsDApresMatch: 2,
      rapportsDeScouting: 1,
    });
    const exp = await a("GET", `/droits/joueurs/${ids.joueur}/export`);
    expect(exp.statut).toBe(200);
    expect(exp.corps.lignesDeFeuillesDeMatch.map((c: any) => c.id)).toEqual([ids.compoAncien]);
    expect(exp.corps.textesLibresQuiLeCitent).toEqual(
      expect.arrayContaining([
        { table: "bilansDApresMatch", id: ids.bilan, champs: ["positifs"] },
        { table: "observationsSurAdversaire", id: ids.obs, champs: ["valeurs"] },
        expect.objectContaining({ table: "rapportsDeScouting", id: ids.rapport }),
      ]),
    );
    expect(exp.corps.textesLibresQuiLeCitent).toHaveLength(3);
    // L'export ne contient pas le texte (qui peut citer d'autres personnes).
    expect(JSON.stringify(exp.corps.textesLibresQuiLeCitent)).not.toMatch(/presse|danger|Surveiller/);
  });

  it("l'effacement retire le nom des lignes de l'ancien club, des bilans, observations et rapports ; pas les autres", async () => {
    const r = await t.appel(admin)("POST", `/droits/joueurs/${ids.joueur}/effacement`, { simulation: false });
    expect(r.statut).toBe(200);
    expect(r.corps.bilan.marqueursDeSuppression).toBeGreaterThan(0);
    const ds = t.ds;

    expect(await ds.getRepository(Composition).findOneByOrFail({ id: ids.compoAncien })).toMatchObject({
      nom: "Anonyme",
      prenom: null,
      licence: null,
    });
    expect((await ds.getRepository(EvenementMatch).findOneByOrFail({ id: ids.evtAncien })).joueur).toBe("Anonyme");
    expect(await ds.getRepository(Composition).findOneByOrFail({ id: ids.homonymeAutreMatch })).toMatchObject({
      nom: "ANCIENNE",
      prenom: "Rose",
    });
    expect(await ds.getRepository(Composition).findOneByOrFail({ id: ids.homonyme })).toMatchObject({
      nom: "ANCIENNE",
      licence: "LICAUTRE9",
    });

    expect(await ds.getRepository(BilanMatch).findOneByOrFail({ id: ids.bilan })).toMatchObject({
      positifs: "Anonyme a tres bien presse",
      aTravailler: "RAS",
    });
    expect((await ds.getRepository(ObservationAdversaire).findOneByOrFail({ id: ids.obs })).valeurs).toEqual({
      jeu: { commentaire: "Anonyme est le danger" },
      autre: { n: 3 },
    });
    const rap = await ds.getRepository(RapportScouting).findOneByOrFail({ id: ids.rapport });
    expect(rap.commentaires).toBe("Surveiller Anonyme");
    expect(rap.capitaine).toBeNull();
    expect(rap.joueursSuspendus).toEqual(["Autre Joueur"]);
    expect(rap.joueursCles).toEqual([]);
    expect(rap.forces).toEqual(["pressing"]);
    expect(rap.resultats).toEqual([{ texte: "buteuse : Anonyme" }]);
    expect(rap.dernier11).toEqual([
      { nom: "Anonyme", numero: 9 },
      { nom: "Zoe Voisine", numero: 10 },
    ]);
    expect((await ds.getRepository(RapportScouting).findOneByOrFail({ id: "rap-autre" })).capitaine).toBe("Zoe Voisine");

    // Plus rien a effacer apres coup.
    const apres = await t.appel(admin)("POST", `/droits/joueurs/${ids.joueur}/effacement`, { simulation: true });
    expect(apres.corps.bilan).toMatchObject({ lignesDeFeuillesDeMatch: 0, bilansEtObservationsDApresMatch: 0, rapportsDeScouting: 0 });
  });

  it("un compte : ce qu'il a ecrit est liste dans l'export, et sa signature disparait a l'effacement (le contenu reste au club)", async () => {
    const { f, ds } = t;
    const u = await t.compte({ login: "CAUTEUR01", role: "user", clubId: m.ol.id });
    const uid = u.user.id;
    const cree = await t.compte({ login: "CCREE00001", role: "user", clubId: m.ol.id });
    await ds.getRepository(Utilisateur).update({ id: cree.user.id }, { createdById: uid });
    const match = await f.match({
      clubDom: m.ol.id,
      clubExt: m.mions.id,
      saisonId: m.s26.id,
      date: "2026-12-01",
      scoreDom: 0,
      scoreExt: 0,
    } as any);
    await ds
      .getRepository(BilanMatch)
      .insert({ id: "bilan-c", matchId: match.id, clubId: m.ol.id, positifs: "Bonne attitude du groupe", auteurId: uid } as any);
    await ds
      .getRepository(ObservationAdversaire)
      .insert({ id: "obs-c", matchId: match.id, clubId: m.ol.id, adversaireId: m.mions.id, valeurs: {}, auteurId: uid } as any);
    await ds.getRepository(NoteJoueurMatch).insert({
      id: "note-c",
      matchId: match.id,
      joueurId: m.joueurOl.id,
      clubId: m.ol.id,
      note: 6,
      commentaire: null,
      auteurId: uid,
    } as any);
    await ds.getRepository(EvenementDirect).insert({
      id: "direct-c",
      matchId: match.id,
      clubId: m.ol.id,
      cote: "dom",
      periode: 1,
      type: "tir",
      minute: 12,
      contextes: [],
      auteurId: uid,
    } as any);
    await ds.getRepository(RapportScouting).insert({
      id: "rap-sign",
      clubId: m.ol.id,
      equipeNom: "Mions",
      auteur: `${u.user.prenom} ${u.user.nom}`,
      commentaires: "RAS",
      joueursSuspendus: [],
      joueursCles: [],
      forces: [],
      faiblesses: [],
      resultats: [],
      dernier11: [],
    } as any);

    // Un rapport signe du meme nom dans un AUTRE club : jamais touche.
    await ds.getRepository(RapportScouting).insert({
      id: "rap-homonyme",
      clubId: m.mions.id,
      equipeNom: "OL",
      auteur: `${u.user.prenom} ${u.user.nom}`,
      commentaires: "RAS",
      joueursSuspendus: [],
      joueursCles: [],
      forces: [],
      faiblesses: [],
      resultats: [],
      dernier11: [],
    } as any);
    await ds.getRepository(DemandeDroit).insert({
      id: "dem-signale",
      reference: "DR-2026-9001",
      type: "signalement",
      objet: "joueur",
      origine: "staff",
      statut: "recue",
      recueLe: "2026-12-01T00:00:00.000Z",
      echeance: "2026-12-31T00:00:00.000Z",
      signalePar: uid,
      clubId: m.ol.id,
    } as any);
    const a = t.appel(admin);
    const exp = await a("GET", `/droits/comptes/${uid}/export`);
    expect(exp.statut).toBe(200);
    expect(exp.corps.contenuEcrit).toMatchObject({
      bilansDApresMatch: [{ id: "bilan-c", matchId: match.id }],
      observationsSurAdversaire: [{ id: "obs-c", matchId: match.id, adversaireId: m.mions.id }],
      notesDeJoueurs: [{ id: "note-c", matchId: match.id }],
      evenementsDuDirect: [{ id: "direct-c", matchId: match.id, type: "tir", minute: 12 }],
      comptesCrees: 1,
      rapportsDeScoutingSignes: ["rap-sign"],
    });
    expect(JSON.stringify(exp.corps.contenuEcrit)).not.toContain("Bonne attitude");

    const apercu = await a("POST", `/droits/comptes/${uid}/effacement`, { simulation: true });
    expect(apercu.corps.bilan).toMatchObject({
      bilansDApresMatchDesignes: 1,
      observationsDesignees: 1,
      notesDeJoueursDesignees: 1,
      evenementsDuDirectDesignes: 1,
      comptesCreesDesignes: 1,
      rapportsDeScoutingSignes: 1,
    });

    expect((await a("POST", `/droits/comptes/${uid}/effacement`, { simulation: false })).statut).toBe(200);
    expect(await ds.getRepository(BilanMatch).findOneByOrFail({ id: "bilan-c" })).toMatchObject({
      auteurId: null,
      positifs: "Bonne attitude du groupe",
    });
    expect((await ds.getRepository(ObservationAdversaire).findOneByOrFail({ id: "obs-c" })).auteurId).toBeNull();
    expect((await ds.getRepository(NoteJoueurMatch).findOneByOrFail({ id: "note-c" })).auteurId).toBeNull();
    expect((await ds.getRepository(EvenementDirect).findOneByOrFail({ id: "direct-c" })).auteurId).toBeNull();
    expect((await ds.getRepository(Utilisateur).findOneByOrFail({ id: cree.user.id })).createdById).toBeNull();
    expect(await ds.getRepository(DemandeDroit).findOneByOrFail({ id: "dem-signale" })).toMatchObject({
      signalePar: null,
      statut: "recue",
    });
    expect((await ds.getRepository(RapportScouting).findOneByOrFail({ id: "rap-sign" })).auteur).toBeNull();
    expect((await ds.getRepository(RapportScouting).findOneByOrFail({ id: "rap-homonyme" })).auteur).toBe(`${u.user.prenom} ${u.user.nom}`);
  });
});
