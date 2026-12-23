import { DELAI_SANS_DEMANDE_MS, ReconstructionTacheService } from "@/features/derivation/reconstruction-tache.service";

/** Une reconstruction qu'on termine a la main. */
function fausseDerivation() {
  const appels: { finir: (r?: unknown) => void; echouer: (e: Error) => void }[] = [];
  const derivation = {
    rebuildAll: () =>
      new Promise((finir, echouer) => appels.push({ finir: (r) => finir(r ?? { ok: true, joueurs: 3, classement: 2 }), echouer })),
  };
  return { derivation, appels };
}
const attendre = () => new Promise((r) => setImmediate(r));

describe("reconstruction en tache de fond", () => {
  it("rend la main tout de suite, puis l'etat passe a terminee avec le resultat", async () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    const t = taches.lancer();
    expect(t).toMatchObject({ statut: "en_cours", resultat: null });
    appels[0].finir();
    await attendre();
    expect(taches.etat(t.id)).toMatchObject({ statut: "terminee", resultat: { joueurs: 3, classement: 2 }, erreur: null });
    expect(taches.etat(t.id)!.fin).not.toBeNull();
    expect(taches.etat("inconnue")).toBeNull();
  });

  it("une demande pendant la reconstruction la rejoint, et la relance UNE fois a la fin (feuilles importees entre-temps)", async () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    const t = taches.lancer();
    expect(taches.lancer().id).toBe(t.id);
    expect(taches.lancer().id).toBe(t.id);
    appels[0].finir();
    await attendre();
    expect(appels).toHaveLength(2); // relancee une seule fois, malgre deux demandes
    expect(taches.etat(t.id)!.statut).toBe("en_cours");
    appels[1].finir({ ok: true, joueurs: 4, classement: 2 });
    await attendre();
    expect(taches.etat(t.id)).toMatchObject({ statut: "terminee", resultat: { joueurs: 4 } });
    // Une nouvelle demande apres la fin : une nouvelle tache.
    expect(taches.lancer().id).not.toBe(t.id);
  });

  it("un echec est rapporte avec son message, et n'empeche pas d'en relancer une", async () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    const t = taches.lancer();
    appels[0].echouer(new Error("base injoignable"));
    await attendre();
    expect(taches.etat(t.id)).toMatchObject({ statut: "echec", erreur: "base injoignable" });
    expect(taches.lancer().statut).toBe("en_cours");
  });
});

describe("reconstruction apres un import", () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ["setImmediate"] }));
  afterEach(() => jest.useRealTimers());

  it("un compte qui n'a rien importe est refuse ; un importateur a droit a une demande", () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    expect(() => taches.lancerApresImport("a")).toThrow("administrateurs");
    taches.noterImport("a");
    expect(() => taches.lancerApresImport("b")).toThrow("administrateurs");
    expect(taches.lancerApresImport("a").statut).toBe("en_cours");
    expect(() => taches.lancerApresImport("a")).toThrow("administrateurs");
    jest.advanceTimersByTime(DELAI_SANS_DEMANDE_MS * 2);
    expect(appels).toHaveLength(1); // la demande a desarme le depart automatique
  });

  it("sans demande (onglet ferme), une seule reconstruction part apres le dernier import, et la demande tardive la suit", async () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    taches.noterImport("a");
    jest.advanceTimersByTime(DELAI_SANS_DEMANDE_MS - 1);
    taches.noterImport("a");
    jest.advanceTimersByTime(DELAI_SANS_DEMANDE_MS - 1);
    expect(appels).toHaveLength(0);
    jest.advanceTimersByTime(1);
    expect(appels).toHaveLength(1);
    const suivie = taches.lancerApresImport("a");
    appels[0].finir();
    await attendre();
    expect(taches.etat(suivie.id)!.statut).toBe("terminee");
    expect(appels).toHaveLength(1);
  });

  it("une feuille importee pendant une reconstruction la fait relancer", async () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    taches.lancer();
    taches.noterImport("a");
    taches.lancerApresImport("a");
    appels[0].finir();
    await attendre();
    expect(appels).toHaveLength(2);
  });

  it("si la derniere reconstruction a echoue, la demande de l'importateur en relance une", async () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    taches.noterImport("a");
    jest.advanceTimersByTime(DELAI_SANS_DEMANDE_MS);
    appels[0].echouer(new Error("base injoignable"));
    await attendre();
    expect(taches.lancerApresImport("a").statut).toBe("en_cours");
    expect(appels).toHaveLength(2);
  });

  it("l'arret de l'API annule le depart automatique", () => {
    const { derivation, appels } = fausseDerivation();
    const taches = new ReconstructionTacheService(derivation as any);
    taches.noterImport("a");
    taches.onModuleDestroy();
    jest.advanceTimersByTime(DELAI_SANS_DEMANDE_MS * 2);
    expect(appels).toHaveLength(0);
  });
});
