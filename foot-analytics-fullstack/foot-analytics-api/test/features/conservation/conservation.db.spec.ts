// La purge de conservation sur une vraie base : blessures anciennes supprimees, feuilles des saisons anciennes sans nom, fiches
// inactives anonymisees, comptes desactives depuis longtemps supprimes ; ce qui est recent ne bouge pas. Mode simulation : rien.

import { NoteJoueurMatch } from "@/features/apres-match/note-joueur-match.entity";
import { JournalAudit } from "@/features/audit/journal-audit.entity";
import { Blessure } from "@/features/blessures/blessure.entity";
import { BilanMatch } from "@/features/apres-match/bilan-match.entity";
import { DemandeDroit } from "@/features/demandes-droits/demande-droit.entity";
import { EvenementDirect } from "@/features/direct/evenement-direct.entity";
import { InvitationDirect } from "@/features/direct/invitation-direct.entity";
import { IaEntrainement } from "@/features/ia/ia-entrainement.entity";
import { RapportScouting } from "@/features/scouting/rapport-scouting.entity";
import { Exercice } from "@/features/exercices/exercice.entity";
import { ConservationService } from "@/features/conservation/conservation.service";
import { Joueur } from "@/features/joueurs/joueur.entity";
import { Composition } from "@/features/matchs/composition.entity";
import { EvenementMatch } from "@/features/matchs/evenement-match.entity";
import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { AppTest, creerAppTest } from "@test/support/app-test";
import { creerMonde, Monde } from "@test/support/monde";

const LE = new Date(Date.UTC(2026, 11, 17));
const DUREES = { santeAnnees: 3, joueurSaisons: 5, compteDesactiveMois: 12 };

describe("purge de conservation (base)", () => {
  let t: AppTest;
  let m: Monde;
  let svc: ConservationService;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    t = await creerAppTest();
    m = await creerMonde(t);
    svc = t.app.get(ConservationService);
    const { f, ds } = t;
    // Une saison ancienne (2019) avec un match, sa feuille et ses evenements.
    const s19 = await f.saison("2019-2020", 2019, { actif: false });
    const vieux = await f.match({ clubDom: m.ol.id, clubExt: m.mions.id, saisonId: s19.id, date: "2019-10-06", statut: "joue" } as any);
    ids.compoVieille = (await f.compo({ matchId: vieux.id, cote: "dom", nom: "ANCIEN", prenom: "Pierre", licence: "LICOLD1" })).id;
    ids.evtVieux = (await f.evenement({ matchId: vieux.id, type: "but", joueur: "ANCIEN Pierre", equipe: "dom" })).id;
    // Une feuille recente garde ses noms.
    ids.compoRecente = (await f.compo({ matchId: m.m26.id, cote: "dom", nom: "RECENT", prenom: "Paul", licence: "LICNEW1" })).id;
    // Fiches : une inactive creee en 2019, une active (licence sur une feuille recente).
    const joueurs = ds.getRepository(Joueur);
    ids.inactif = (
      await f.joueur({ nom: "OUBLIE", prenom: "Marc", clubId: m.ol.id, licence: "LICOLD2", commentaire: "note", tailleCm: 170 } as any)
    ).id;
    ids.actif = (await f.joueur({ nom: "RECENT", prenom: "Paul", clubId: m.ol.id, licence: "LICNEW1" } as any)).id;
    await joueurs.update(ids.inactif, { createdAt: new Date(Date.UTC(2019, 0, 1)) } as never);
    await joueurs.update(ids.actif, { createdAt: new Date(Date.UTC(2019, 0, 1)) } as never);
    // Un match importe sans saison, recent : son joueur reste actif et sa feuille garde ses noms.
    const sansSaison = await f.match({ clubDom: m.ol.id, clubExt: m.mions.id, date: "2026-10-20", statut: "joue" } as any);
    ids.compoSansSaison = (await f.compo({ matchId: sansSaison.id, cote: "dom", nom: "SANSSAISON", prenom: "Leo", licence: "LICNS01" })).id;
    ids.actifSansSaison = (await f.joueur({ nom: "SANSSAISON", prenom: "Leo", clubId: m.ol.id, licence: "LICNS01" } as any)).id;
    await joueurs.update(ids.actifSansSaison, { createdAt: new Date(Date.UTC(2019, 0, 1)) } as never);
    // Une note d'apres-match sur le vieux match : supprimee avec lui.
    const notes = ds.getRepository(NoteJoueurMatch);
    ids.noteVieille = (
      await notes.save(
        notes.create({ id: "note-vieille", matchId: vieux.id, joueurId: ids.inactif, clubId: m.ol.id, note: 6, commentaire: "bien" }),
      )
    ).id;
    // Blessures : une de 2022 (expiree), une de 2025 (gardee).
    const bles = ds.getRepository(Blessure);
    ids.vieilleBlessure = (
      await bles.save(
        bles.create({ joueurId: ids.actif, clubId: m.ol.id, localisation: "Genou", dateDebut: "2022-10-10", statut: "Reprise" }),
      )
    ).id;
    ids.blessureEnCours = (
      await bles.save(
        bles.create({ joueurId: ids.actif, clubId: m.ol.id, localisation: "Hanche", dateDebut: "2021-10-10", statut: "Indisponible" }),
      )
    ).id;
    ids.blessureRecente = (
      await bles.save(
        bles.create({ joueurId: ids.actif, clubId: m.ol.id, localisation: "Dos", dateDebut: "2025-10-10", statut: "Reprise" }),
      )
    ).id;
    // Comptes : un desactive depuis 2024 (a supprimer), un desactive il y a un mois (garde), un admin desactive (jamais supprime).
    ids.vieuxCompte = (
      await t.compte({ login: "CVIEUX01", role: "user", clubId: m.ol.id, desactiveLe: "2024-01-01T00:00:00.000Z" } as any)
    ).user.id;
    ids.compteRecent = (
      await t.compte({ login: "CRECENT1", role: "user", clubId: m.ol.id, desactiveLe: "2026-11-17T00:00:00.000Z" } as any)
    ).user.id;
    const exos = ds.getRepository(Exercice);
    await exos.insert({
      id: "exo-auteur",
      clubId: m.ol.id,
      auteurId: ids.vieuxCompte,
      auteurNom: "Vieux Compte",
      nom: "Rondo",
      themes: [],
      categories: [],
      dureeMin: 10,
      nbJoueurs: 8,
      rpe: 5,
      schema: [],
      materielManuel: [],
    } as any);
    ids.exercice = "exo-auteur";
    // Evenement du direct d'un vieux match : le nom ET l'identifiant du joueur sont retires.
    const direct = ds.getRepository(EvenementDirect);
    await direct.insert({
      id: "direct-vieux",
      matchId: vieux.id,
      clubId: m.ol.id,
      cote: "dom",
      periode: 1,
      type: "but",
      minute: 10,
      contextes: [],
      joueurId: ids.inactif,
      joueurNom: "Marc OUBLIE",
      joueur2Id: ids.actif,
      joueur2Nom: "Paul RECENT",
      auteurId: ids.vieuxCompte,
    } as any);
    // Invitations : une expiree depuis 60 jours (supprimee), une expiree hier (gardee), une valable (gardee).
    const invitations = ds.getRepository(InvitationDirect);
    const invitation = (id: string, expireLe: string) =>
      invitations.insert({
        id,
        matchId: m.m26.id,
        creePar: ids.vieuxCompte,
        libelle: "Papa de Leo",
        peutChrono: false,
        jetonEmpreinte: `jeton-${id}`,
        expireLe,
      } as any);
    await invitation("inv-vieille", "2026-10-15T00:00:00.000Z");
    await invitation("inv-recente", "2026-12-16T00:00:00.000Z");
    await invitation("inv-valable", "2027-01-15T00:00:00.000Z");
    // Registre des demandes de droits : close il y a 4 ans (supprimee), close il y a 1 an (gardee), ouverte ancienne (gardee).
    const demandes = ds.getRepository(DemandeDroit);
    const demande = (id: string, statut: string, traiteeLe: string | null, signalePar: string | null = null) =>
      demandes.insert({
        id,
        reference: `DR-${id}`,
        type: "acces",
        objet: "joueur",
        origine: "personne",
        statut,
        recueLe: "2022-01-01T00:00:00.000Z",
        echeance: "2022-01-31T00:00:00.000Z",
        traiteeLe,
        signalePar,
      } as any);
    await demande("dem-vieille", "traitee", "2022-12-01T00:00:00.000Z", ids.vieuxCompte);
    await demande("dem-recente", "traitee", "2025-12-01T00:00:00.000Z");
    await demande("dem-ouverte", "recue", null);
    // Entrainements IA : un de 200 jours (listes nominatives videes, mesures gardees), un de 10 jours (garde tel quel).
    const resultatIa = {
      pires: [{ matchId: "x", manques: [{ nom: "ANCIEN Pierre", proba: 0.1 }], fauxPositifs: [] }],
      difficiles: [{ nom: "OUBLIE Marc", equipe: "OL", matchs: 8 }],
      global: { modele: { onze: 0.7 } },
    };
    const ia = ds.getRepository(IaEntrainement);
    await ia.insert({
      id: "ia-vieux",
      statut: "termine",
      options: { optimiser: false, saisonIds: null },
      resultat: resultatIa,
      creeLe: "2026-05-31T00:00:00.000Z",
    } as any);
    await ia.insert({
      id: "ia-recent",
      statut: "termine",
      options: { optimiser: false, saisonIds: null },
      resultat: resultatIa,
      creeLe: "2026-12-07T00:00:00.000Z",
    } as any);
    // Un rapport de scouting signe du nom du compte a supprimer (dans son club) : la signature disparait avec le compte.
    const compteSigne = await ds.getRepository(Utilisateur).findOneByOrFail({ id: ids.vieuxCompte });
    await ds.getRepository(RapportScouting).insert({
      id: "rap-signe",
      clubId: m.ol.id,
      equipeNom: "Mions",
      auteur: `${compteSigne.prenom} ${compteSigne.nom}`,
      commentaires: "RAS",
      joueursSuspendus: [],
      joueursCles: [],
      forces: [],
      faiblesses: [],
      resultats: [],
      dernier11: [],
    } as any);
    // Un bilan signe du compte a supprimer : il reste, sans signature.
    await ds
      .getRepository(BilanMatch)
      .insert({ id: "bilan-vieux-compte", matchId: m.m26.id, clubId: m.ol.id, positifs: "RAS", auteurId: ids.vieuxCompte } as any);
    ids.admin = (await t.compte({ login: "CADMIN01", role: "admin", desactiveLe: "2020-01-01T00:00:00.000Z" } as any)).user.id;
  });
  afterAll(() => t.fermer());

  it("en simulation, compte sans rien modifier", async () => {
    const bilan = await svc.purger(LE, DUREES, true);
    expect(bilan.simulation).toBe(true);
    expect(bilan.blessuresSupprimees).toBeGreaterThanOrEqual(1);
    expect(bilan.comptesSupprimes).toBeGreaterThanOrEqual(1);
    expect(bilan).toMatchObject({
      invitationsExpireesSupprimees: 1,
      demandesDroitsSupprimees: 1,
      adminsInactifs: 1,
      resultatsIaAllegesDesNoms: 1,
    });
    expect(await t.ds.getRepository(InvitationDirect).findOneBy({ id: "inv-vieille" })).not.toBeNull();
    expect(await t.ds.getRepository(DemandeDroit).findOneBy({ id: "dem-vieille" })).not.toBeNull();
    expect(await t.ds.getRepository(Blessure).findOneBy({ id: ids.vieilleBlessure })).not.toBeNull();
    expect((await t.ds.getRepository(Composition).findOneBy({ id: ids.compoVieille }))?.nom).toBe("ANCIEN");
  });

  it("supprime, anonymise et garde ce qu'il faut", async () => {
    const bilan = await svc.purger(LE, DUREES, false);
    expect(bilan.simulation).toBe(false);
    const ds = t.ds;
    expect(await ds.getRepository(Blessure).findOneBy({ id: ids.vieilleBlessure })).toBeNull();
    expect(await ds.getRepository(Blessure).findOneBy({ id: ids.blessureRecente })).not.toBeNull();

    expect(await ds.getRepository(Composition).findOneBy({ id: ids.compoVieille })).toMatchObject({
      nom: "Anonyme",
      prenom: null,
      licence: null,
    });
    expect((await ds.getRepository(EvenementMatch).findOneBy({ id: ids.evtVieux }))?.joueur).toBe("Anonyme");
    expect((await ds.getRepository(Composition).findOneBy({ id: ids.compoRecente }))?.nom).toBe("RECENT");

    expect(await ds.getRepository(Joueur).findOneBy({ id: ids.inactif })).toMatchObject({
      nom: "Anonyme",
      prenom: null,
      licence: null,
      commentaire: null,
      tailleCm: null,
    });
    expect((await ds.getRepository(Joueur).findOneBy({ id: ids.actif }))?.nom).toBe("RECENT");

    expect(await ds.getRepository(Blessure).findOneBy({ id: ids.blessureEnCours })).not.toBeNull();
    expect((await ds.getRepository(Composition).findOneBy({ id: ids.compoSansSaison }))?.nom).toBe("SANSSAISON");
    expect((await ds.getRepository(Joueur).findOneBy({ id: ids.actifSansSaison }))?.nom).toBe("SANSSAISON");
    expect(await ds.getRepository(NoteJoueurMatch).findOneBy({ id: ids.noteVieille })).toBeNull();
    expect(await ds.getRepository(Exercice).findOneBy({ id: ids.exercice })).toMatchObject({ auteurId: null, auteurNom: null });
    const users = ds.getRepository(Utilisateur);
    expect(await users.findOneBy({ id: ids.vieuxCompte })).toBeNull();
    expect(await users.findOneBy({ id: ids.compteRecent })).not.toBeNull();
    expect(await users.findOneBy({ id: ids.admin })).not.toBeNull();

    // Direct : nom et identifiants retires ; invitations expirees depuis longtemps et demandes anciennes supprimees ; le reste garde.
    expect(await ds.getRepository(EvenementDirect).findOneBy({ id: "direct-vieux" })).toMatchObject({
      joueurId: null,
      joueurNom: null,
      joueur2Id: null,
      joueur2Nom: null,
    });
    const invitations = ds.getRepository(InvitationDirect);
    expect(await invitations.findOneBy({ id: "inv-vieille" })).toBeNull();
    expect(await invitations.findOneBy({ id: "inv-recente" })).not.toBeNull();
    expect(await invitations.findOneBy({ id: "inv-valable" })).not.toBeNull();
    const demandes = ds.getRepository(DemandeDroit);
    expect(await demandes.findOneBy({ id: "dem-vieille" })).toBeNull();
    expect(await demandes.findOneBy({ id: "dem-recente" })).not.toBeNull();
    expect(await demandes.findOneBy({ id: "dem-ouverte" })).not.toBeNull();
    // IA : l'entrainement ancien perd ses listes nominatives mais garde ses mesures ; le recent reste entier.
    const iaRepo = ds.getRepository(IaEntrainement);
    const ancien = await iaRepo.findOneByOrFail({ id: "ia-vieux" });
    expect(ancien.resultat).toMatchObject({ pires: [], difficiles: [], global: { modele: { onze: 0.7 } } });
    expect((await iaRepo.findOneByOrFail({ id: "ia-recent" })).resultat?.difficiles).toHaveLength(1);
    expect((await ds.getRepository(RapportScouting).findOneByOrFail({ id: "rap-signe" })).auteur).toBeNull();
    // Le compte supprime laisse son contenu au club, sans signature.
    expect(await ds.getRepository(BilanMatch).findOneBy({ id: "bilan-vieux-compte" })).toMatchObject({ auteurId: null, positifs: "RAS" });
    expect((await ds.getRepository(EvenementDirect).findOneBy({ id: "direct-vieux" }))?.auteurId).toBeNull();
    expect(bilan.adminsInactifs).toBe(1);

    // Chaque passage laisse une trace, meme sans rien a purger ; la suppression d'un compte a la sienne.
    const traces = await ds.getRepository(JournalAudit).find();
    expect(traces.filter((x: any) => x.action === "conservation.purge").length).toBeGreaterThanOrEqual(2);
    expect(traces.some((x: any) => x.action === "compte.suppression" && String(x.cible).includes(ids.vieuxCompte))).toBe(true);
    // Un second passage ne trouve plus rien : la purge est stable.
    const second = await svc.purger(LE, DUREES, false);
    expect(
      second.blessuresSupprimees +
        second.lignesFeuillesAnonymisees +
        second.joueursAnonymises +
        second.comptesSupprimes +
        second.invitationsExpireesSupprimees +
        second.demandesDroitsSupprimees +
        second.resultatsIaAllegesDesNoms,
    ).toBe(0);
  });
});
