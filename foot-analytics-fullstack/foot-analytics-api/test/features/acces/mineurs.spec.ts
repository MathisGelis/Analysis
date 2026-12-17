import {
  ageAu,
  ageMaxCategorie,
  cleNom,
  equipeProtegee,
  estJoueurProtege,
  indexerNom,
  initiale,
  INSTANTANE_VIDE,
  type InstantaneMineurs,
  nomLibreProtege,
  type NomProtege,
  pseudonyme,
} from "@/features/acces/mineurs";
import { filtrerReponse } from "@/features/acces/visibilite";

const LE = new Date(Date.UTC(2026, 11, 17));

const instantane = (extra: Partial<InstantaneMineurs> = {}): InstantaneMineurs => ({ ...INSTANTANE_VIDE, ...extra });

describe("joueurs de moins de 15 ans des autres clubs : regles", () => {
  it("age revolu, formats ISO et francais, date illisible", () => {
    expect(ageAu("2011-12-17", LE)).toBe(15);
    expect(ageAu("2011-12-18", LE)).toBe(14);
    expect(ageAu("18/12/2011", LE)).toBe(14);
    expect(ageAu("n'importe quoi", LE)).toBeNull();
    expect(ageAu(null, LE)).toBeNull();
  });

  it("age le plus eleve d'une categorie : numero, age en clair, appellations ; adultes : aucun", () => {
    expect(ageMaxCategorie("U13")).toBe(12);
    expect(ageMaxCategorie("Jeunes U15 R1")).toBe(14);
    expect(ageMaxCategorie("u-11")).toBe(10);
    expect(ageMaxCategorie("13 ans")).toBe(13);
    expect(ageMaxCategorie("Benjamins")).toBe(11);
    expect(ageMaxCategorie("Foot animation")).toBe(7);
    for (const c of ["Seniors", "Vétérans", "", null]) expect(ageMaxCategorie(c)).toBeNull();
  });

  it("une equipe de jeunes est protegee tant que ses joueurs peuvent avoir moins de 15 ans aujourd'hui", () => {
    expect(equipeProtegee("U15", 2026, 2026)).toBe(true); // 14 ans au plus
    expect(equipeProtegee("U15", 2025, 2026)).toBe(false); // 15 ans au plus maintenant
    expect(equipeProtegee("U13", 2024, 2026)).toBe(true); // 12 + 2 = 14
    expect(equipeProtegee("U13", 2023, 2026)).toBe(false); // 12 + 3 = 15
    expect(equipeProtegee("U16", 2026, 2026)).toBe(false);
    expect(equipeProtegee("Seniors", 2026, 2026)).toBe(false);
  });

  it("noms : forme comparable, index dans les deux ordres, jamais sans prenom", () => {
    expect(cleNom("  Élodie  du-Pont ")).toBe("ELODIE DU PONT");
    const noms = new Map<string, NomProtege>();
    indexerNom(noms, "MARTIN", "Lucas", "c1");
    indexerNom(noms, "SEUL", null, "c1");
    expect([...noms.keys()].sort()).toEqual(["LUCAS MARTIN", "MARTIN LUCAS"]);
    expect(initiale("martin")).toBe("M.");
    expect(pseudonyme("Lucas", "MARTIN")).toBe("Lucas M.");
    expect(pseudonyme(null, "MARTIN")).toBe("M.");
  });

  it("un objet joueur est reconnu par sa date (qui ne leve jamais une protection), sa fiche, sa licence, son equipe ou son nom", () => {
    const noms = new Map<string, NomProtege>();
    indexerNom(noms, "MARTIN", "Lucas", "c1");
    const inst = instantane({ ids: new Set(["j1"]), licences: new Set(["L1"]), equipes: new Set(["e1"]), noms });
    expect(estJoueurProtege({ nom: "A", prenom: "B", dateNaissance: "2014-01-01" }, INSTANTANE_VIDE, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", prenom: "B", dateNaissance: "2000-01-01", id: "j1" }, inst, LE)).toBe(true); // date fausse : reste protege
    expect(estJoueurProtege({ nom: "A", joueurId: "j1" }, inst, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", licence: "L1" }, inst, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "A", prenom: null, equipeId: "e1" }, inst, LE)).toBe(true);
    expect(estJoueurProtege({ nom: "MARTIN", prenom: "Lucas" }, inst, LE, "c1")).toBe(true);
    expect(estJoueurProtege({ nom: "MARTIN", prenom: "Lucas" }, inst, LE, "c2")).toBe(false); // homonyme d'un autre club
    // Une equipe ou un club ne sont pas des joueurs, meme rattaches a une equipe protegee.
    expect(estJoueurProtege({ nom: "Mions U13", equipeId: "e1", clubId: "c1" }, inst, LE)).toBe(false);
    expect(estJoueurProtege({ id: "j1" }, inst, LE)).toBe(false);
  });

  it("un texte libre qui est un nom protege devient son pseudonyme, sauf pour le club du joueur", () => {
    const noms = new Map<string, NomProtege>();
    indexerNom(noms, "MARTIN", "Lucas", "c1");
    const inst = instantane({ noms });
    expect(nomLibreProtege("MARTIN Lucas", inst, () => false)).toBe("Lucas M.");
    expect(nomLibreProtege("lucas martin", inst, () => false)).toBe("Lucas M.");
    expect(nomLibreProtege("MARTIN Lucas", inst, (c) => c === "c1")).toBeNull();
    expect(nomLibreProtege("MARTIN", inst, () => false)).toBeNull();
    expect(nomLibreProtege("Autre Joueur", inst, () => false)).toBeNull();
    // Dans une phrase (titre d'une faiblesse du rapport d'avant-match), sur des mots entiers seulement.
    expect(nomLibreProtege("Forte dépendance à Lucas Martin (3 buts)", inst, () => false)).toBe("Forte dépendance à Lucas M. (3 buts)");
    expect(nomLibreProtege("MARTIN Lucas et MARTIN Lucas", inst, () => false)).toBe("Lucas M. et Lucas M.");
    expect(nomLibreProtege("LUCASSE MARTINEZ", inst, () => false)).toBeNull();
    const accents = new Map<string, NomProtege>();
    indexerNom(accents, "DU PONT", "Élodie", "c1");
    expect(nomLibreProtege("But de DU PONT Elodie", instantane({ noms: accents }), () => false)).toBe("But de Élodie D.");
    const apostrophe = new Map<string, NomProtege>();
    indexerNom(apostrophe, "D'ALMEIDA", "Noé", "c1");
    expect(nomLibreProtege("Carton pour D\u2019ALMEIDA Noé", instantane({ noms: apostrophe }), () => false)).toBe("Carton pour Noé D.");
  });
});

describe("filtre de reponse avec la protection", () => {
  it("prenom + initiale pour un autre club (objets et textes libres), rien ne change pour son propre club", () => {
    const noms = new Map<string, NomProtege>();
    indexerNom(noms, "MARTIN", "Lucas", "autre");
    const inst = instantane({ noms });
    const corps = {
      joueurs: [
        { id: "j1", nom: "MARTIN", prenom: "Lucas", clubId: "autre", licence: "L1", dateNaissance: "2014-05-01" },
        { id: "j2", nom: "DURAND", prenom: "Luc", clubId: "moi", dateNaissance: "2014-05-01" },
        { id: "j3", nom: "GRAND", prenom: "Paul", clubId: "autre", dateNaissance: "1995-05-01" },
      ],
      evenements: [{ type: "but", joueur: "MARTIN Lucas", equipe: "ext" }],
      buteurs: ["MARTIN Lucas", "GRAND Paul"],
    };
    const gere = (club: string | null | undefined) => club === "moi";
    const sortie = filtrerReponse(corps, gere, {}, 0, {
      objet: (o, club) => estJoueurProtege(o, inst, LE, club),
      texte: (t) => nomLibreProtege(t, inst, (c) => gere(c)),
    });
    const [a, b, c] = sortie.joueurs as Record<string, unknown>[];
    expect(a).toMatchObject({ nom: "M.", prenom: "Lucas", licence: null, dateNaissance: null, moins15: true });
    expect(b).toMatchObject({ nom: "DURAND", dateNaissance: "2014-05-01" });
    expect(b.moins15).toBeUndefined();
    expect(c).toMatchObject({ nom: "GRAND", dateNaissance: null });
    expect(c.moins15).toBeUndefined();
    expect(sortie.evenements[0].joueur).toBe("Lucas M.");
    expect(sortie.buteurs).toEqual(["Lucas M.", "GRAND Paul"]);
  });
});
