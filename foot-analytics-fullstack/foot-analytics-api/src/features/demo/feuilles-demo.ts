// src/features/demo/feuilles-demo.ts
//
// Fabrique les feuilles de match du club de demonstration, au format du lecteur de PDF (parser/parse_fmi.py) : elles passent ensuite par le
// vrai import, et tout le reste (effectifs, classement, statistiques) est calcule par l'application. Fonctions pures et deterministes : la
// meme date donne toujours les memes feuilles.

import { anneeDebutPourDate } from "@/common/saison-date";

import {
  ARBITRES_DEMO,
  CLUBS_DEMO,
  EFFECTIF_VALDOISE,
  MOTIF_ROUGE,
  MOTIFS_JAUNES,
  NOMS_DEMO,
  PouleDemo,
  POULES_DEMO,
  PRENOMS_DEMO,
  TERRAINS_DEMO,
} from "./donnees-demo";

export type CoteFeuille = "recevante" | "visiteuse";
export interface JoueurFeuille {
  numero: number;
  nom: string;
  prenom: string;
  licence: string;
  titulaire: boolean;
  capitaine: boolean;
}
export interface FeuilleDemo {
  numero_match: string;
  numero_affaire: string;
  date: string;
  heure: string;
  competition: string;
  journee: string;
  poule: string;
  terrain: string;
  equipe_recevante: string;
  equipe_visiteuse: string;
  club_recevant_id: string;
  club_visiteur_id: string;
  score_recevant: number;
  score_visiteur: number;
  officiels: { role: string; nom_complet: string; licence: string }[];
  encadrement: { nom_complet: string; licence: string; fonction: string; equipe: CoteFeuille }[];
  compo_recevante: JoueurFeuille[];
  compo_visiteuse: JoueurFeuille[];
  remplacements: {
    equipe: CoteFeuille;
    sortant_licence: string;
    sortant_nom: string;
    entrant_licence: string;
    entrant_nom: string;
    minute: number;
    arret: number;
  }[];
  cartons: {
    equipe: string;
    licence: string;
    joueur: string;
    numero: number;
    motif: string;
    couleur: "jaune" | "rouge";
    minute: number;
    arret: number;
  }[];
  cartons_verts: never[];
  blessures: never[];
  buteurs: {
    equipe: string;
    licence: string;
    buteur: string;
    numero: number;
    type_but: string;
    action: string;
    passeur: string | null;
    minute: number;
    arret: number;
  }[];
}

const JOUR = 86_400_000;
const enIso = (ts: number) => new Date(ts).toISOString().slice(0, 10);
const enFr = (ts: number) => enIso(ts).split("-").reverse().join("/");

/** Tirage pseudo-aleatoire reproductible (mulberry32). */
export function tirage(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Aller-retour par la methode du cercle : pour chaque journee, les rencontres [domicile, exterieur] en indices de la poule. */
export function calendrier(n: number): [number, number][][] {
  let tour = Array.from({ length: n }, (_, i) => i);
  const aller: [number, number][][] = [];
  for (let r = 0; r < n - 1; r++) {
    aller.push(
      Array.from({ length: n / 2 }, (_, i): [number, number] => {
        const [a, b] = [tour[i], tour[n - 1 - i]];
        return (r + i) % 2 === 0 ? [a, b] : [b, a];
      }),
    );
    tour = [tour[0], tour[n - 1], ...tour.slice(1, n - 1)];
  }
  return [...aller, ...aller.map((j) => j.map(([a, b]): [number, number] => [b, a]))];
}

/** Dates des journees (timestamps UTC) : la derniere jouee est le dimanche passe, les suivantes sont a venir. */
export function datesDesJournees(maintenant: Date, jouees = 11, aVenir = 3): number[] {
  const auj = Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate());
  const dimanche = auj - (new Date(auj).getUTCDay() || 7) * JOUR;
  const dates = (derniere: number, pas: number) =>
    Array.from({ length: jouees + aVenir }, (_, i) => {
      const ecart = i - (jouees - 1);
      return derniere + ecart * (ecart > 0 ? 7 : pas) * JOUR;
    });
  const uneSaison = (d: number[]) => anneeDebutPourDate(enIso(d[0])) === anneeDebutPourDate(enIso(d[d.length - 1]));
  // En debut de saison, les journees se resserrent pour tenir depuis la reprise ; en ete, on montre la fin de la saison passee.
  for (let pas = 7; pas >= 3; pas--) if (uneSaison(dates(dimanche, pas))) return dates(dimanche, pas);
  const annee = anneeDebutPourDate(enIso(dimanche - 60 * JOUR))! + 1;
  const mai = Date.UTC(annee, 4, 17);
  return dates(mai - new Date(mai).getUTCDay() * JOUR, 7);
}

type Fiche = Omit<JoueurFeuille, "titulaire" | "capitaine">;

/** Un numero de licence invente (dix chiffres), propre a chaque joueur : poule, club, numero habituel. */
export const licenceDemo = (rang: number, club: number, numero: number) =>
  `99${rang}${String(club).padStart(2, "0")}${String(numero).padStart(5, "0")}`;

/** L'effectif de chaque club de la poule : 18 noms, numeros habituels de 1 a 18. */
function effectifs(p: PouleDemo, rang: number, pris: Set<string>): Map<number, Fiche[]> {
  const alea = tirage(7000 + rang);
  const choisir = <T>(l: readonly T[]) => l[Math.floor(alea() * l.length)];
  return new Map(
    p.clubs.map((c) => [
      c,
      Array.from({ length: 18 }, (_, i) => {
        const licence = licenceDemo(rang, c, i + 1);
        if (c === 0 && p.code === "S1") {
          const [numero, nom, prenom] = EFFECTIF_VALDOISE[i];
          return { numero, nom: nom.toUpperCase(), prenom, licence };
        }
        let nom: string, prenom: string;
        do {
          nom = choisir(NOMS_DEMO).toUpperCase();
          prenom = choisir(PRENOMS_DEMO);
        } while (pris.has(`${nom} ${prenom}`));
        pris.add(`${nom} ${prenom}`);
        return { numero: i + 1, nom, prenom, licence };
      }),
    ]),
  );
}

/** Qui marque : l'avant-centre d'abord, puis les autres joueurs offensifs. */
const POIDS_BUT: Record<number, number> = { 9: 9, 10: 6, 11: 5, 7: 4, 8: 3, 6: 2, 4: 1, 5: 1, 13: 2, 12: 1 };
const complet = (j: Fiche) => `${j.nom} ${j.prenom}`;

export interface ProgrammeDemo {
  poule: PouleDemo["code"];
  journee: number;
  date: string;
  heure: string;
  /** Indices dans CLUBS_DEMO. */
  dom: number;
  ext: number;
}
export interface SaisonDemo {
  feuilles: FeuilleDemo[];
  /** La feuille du dernier match de Valdoise 1 : laissee de cote, a importer pendant le rendez-vous. */
  aImporter: FeuilleDemo;
  programme: ProgrammeDemo[];
}

export function saisonDemo(maintenant: Date): SaisonDemo {
  const dates = datesDesJournees(maintenant);
  const pris = new Set(EFFECTIF_VALDOISE.map(([, nom, prenom]) => `${nom.toUpperCase()} ${prenom}`));
  const feuilles: FeuilleDemo[] = [];
  const programme: ProgrammeDemo[] = [];
  let aImporter: FeuilleDemo | null = null;
  // Sud-Lac, le prochain adversaire, craque en fin de match : neuf buts encaisses sur dix-sept apres la 60e.
  let encaissesParSudLac = 0;

  POULES_DEMO.forEach((p, rang) => {
    const joueurs = effectifs(p, rang + 1, pris);
    const jouees = p.scores.length;
    const decalage = 11 - jouees; // toutes les poules ont joue dimanche dernier
    calendrier(p.clubs.length).forEach((rencontres, j) => {
      const jour = dates[j + decalage];
      if (jour === undefined) return;
      rencontres.forEach((r, k) => {
        let [a, b] = r.map((i) => p.clubs[i]);
        // Poule de Valdoise 1 : l'aller contre Hautebrise et contre Sud-Lac change de terrain, pour finir chez le premier et recevoir le second.
        const inverse = p.code === "S1" && (a === 0 || b === 0) && [7, 8].includes(a + b);
        if (inverse) [a, b] = [b, a];
        const ts = jour - p.avance * JOUR;
        if (j >= jouees) {
          if (a === 0 || b === 0) programme.push({ poule: p.code, journee: j + 1, date: enIso(ts), heure: p.heure, dom: a, ext: b });
          return;
        }
        const score = p.scores[j].split(" ")[k].split("-").map(Number);
        if (inverse) score.reverse();
        const vedette = p.code === "S1" && j === jouees - 1 && (a === 0 || b === 0);
        const alea = tirage((rang + 1) * 10_000 + j * 100 + k);
        const minutesButs = (club: number, n: number) =>
          Array.from({ length: n }, () => {
            if (p.code === "S1" && club !== 7 && (a === 7 || b === 7)) {
              const tard = encaissesParSudLac++ % 2 === 0;
              return tard ? 61 + Math.floor(alea() * 29) : 5 + Math.floor(alea() * 54);
            }
            return 3 + Math.floor(alea() * 87);
          }).sort((x, y) => x - y);
        const f = feuille({ p, rang, j, k, ts, a, b, score: [score[0], score[1]], joueurs, alea, minutesButs, vedette });
        if (vedette) aImporter = f;
        else feuilles.push(f);
      });
    });
  });
  // Dans l'ordre des dates, comme un club qui importe au fil de la saison.
  const cle = (f: FeuilleDemo) => f.date.split("/").reverse().join("") + f.numero_match;
  feuilles.sort((x, y) => cle(x).localeCompare(cle(y)));
  return { feuilles, aImporter: aImporter!, programme };
}

interface Contexte {
  p: PouleDemo;
  rang: number;
  j: number;
  k: number;
  ts: number;
  a: number;
  b: number;
  score: [number, number];
  joueurs: Map<number, Fiche[]>;
  alea: () => number;
  minutesButs: (club: number, n: number) => number[];
  /** Le match raconte sur la page publique : deux buts, un carton et deux changements choisis. */
  vedette: boolean;
}

function feuille(c: Contexte): FeuilleDemo {
  const { p, a, b, alea, vedette } = c;
  const nomEquipe = (i: number) => `${CLUBS_DEMO[i].nom}${p.suffixe}`;
  const f: FeuilleDemo = {
    numero_match: `99${c.rang + 1}${String(c.j + 1).padStart(2, "0")}${String(c.k + 1).padStart(3, "0")}`,
    numero_affaire: `99${c.rang + 1}${String(c.j * 10 + c.k).padStart(5, "0")}`,
    date: enFr(c.ts),
    heure: p.heure,
    competition: p.competition,
    journee: String(c.j + 1),
    poule: p.poule,
    terrain: `${TERRAINS_DEMO[a % TERRAINS_DEMO.length]}, ${CLUBS_DEMO[a].ville}`,
    equipe_recevante: nomEquipe(a),
    equipe_visiteuse: nomEquipe(b),
    club_recevant_id: CLUBS_DEMO[a].numeroFff,
    club_visiteur_id: CLUBS_DEMO[b].numeroFff,
    score_recevant: c.score[0],
    score_visiteur: c.score[1],
    officiels: [
      { role: "Arbitre centre", nom_complet: ARBITRES_DEMO[(c.j + c.k) % 6], licence: `998000000${(c.j + c.k) % 6}` },
      { role: "Arbitre assistant 1", nom_complet: ARBITRES_DEMO[(c.j + c.k + 2) % 6], licence: `998000000${(c.j + c.k + 2) % 6}` },
      { role: "Arbitre assistant 2", nom_complet: ARBITRES_DEMO[(c.j + c.k + 4) % 6], licence: `998000000${(c.j + c.k + 4) % 6}` },
    ],
    encadrement: [a, b].map((i, n) => ({
      nom_complet:
        i === 0
          ? { S1: "FERRER Dominique", S2: "COSTA Andréa", U17: "COLIN Sacha" }[p.code]
          : `${NOMS_DEMO[(i * 7 + c.rang * 3) % NOMS_DEMO.length].toUpperCase()} ${PRENOMS_DEMO[(i * 5 + c.rang) % PRENOMS_DEMO.length]}`,
      licence: `997${c.rang}${String(i).padStart(6, "0")}`,
      fonction: "E",
      equipe: n === 0 ? "recevante" : "visiteuse",
    })),
    compo_recevante: [],
    compo_visiteuse: [],
    remplacements: [],
    cartons: [],
    cartons_verts: [],
    blessures: [],
    buteurs: [],
  };

  [a, b].forEach((i, n) => {
    const effectif = c.joueurs.get(i)!;
    const par = (numero: number) => effectif[numero - 1];
    const onze = Array.from({ length: 11 }, (_, x) => par(x + 1));
    let banc = [12, 13, 14].map(par);
    if (vedette) {
      if (i === 0) banc = [12, 13, 15].map(par); // Garnier est blesse
    } else {
      // Un ou deux changements d'un match a l'autre : le temps de jeu se partage comme dans un vrai groupe.
      const rotations = Math.floor(alea() * 3);
      const libres = effectif.slice(11).filter((x) => x.numero !== 16);
      for (let r = 0; r < rotations; r++) {
        const poste = 1 + Math.floor(alea() * 10);
        onze[poste] = libres.splice(Math.floor(alea() * libres.length), 1)[0];
      }
      banc = libres.sort(() => alea() - 0.5).slice(0, 3);
      if (alea() < 0.08) onze[0] = par(16);
    }
    const capitaine = onze.includes(par(4)) ? par(4) : onze[7];
    const ligne = (x: Fiche, numero: number, titulaire: boolean): JoueurFeuille => ({
      ...x,
      numero,
      titulaire,
      capitaine: x === capitaine,
    });
    const compo = [...onze.map((x, y) => ligne(x, y + 1, true)), ...banc.map((x, y) => ligne(x, 12 + y, false))];
    f[n === 0 ? "compo_recevante" : "compo_visiteuse"] = compo;
    const equipe: CoteFeuille = n === 0 ? "recevante" : "visiteuse";
    const surFeuille = (x: Fiche) => compo.find((y) => y.licence === x.licence)!;

    const changements: [Fiche, Fiche, number][] =
      vedette && i === 0
        ? [
            [par(7), par(13), 64],
            [par(8), par(12), 84],
          ]
        : [6, 9, 10]
            .sort(() => alea() - 0.5)
            .slice(0, 2 + Math.floor(alea() * 2))
            .map((poste, y): [Fiche, Fiche, number] => [onze[poste], banc[y], 52 + y * 11 + Math.floor(alea() * 9)]);
    for (const [sort, entre, minute] of changements)
      f.remplacements.push({
        equipe,
        sortant_licence: sort.licence,
        sortant_nom: complet(sort),
        entrant_licence: entre.licence,
        entrant_nom: complet(entre),
        minute,
        arret: 0,
      });
    const present = (x: Fiche, minute: number) => {
      const sortie = changements.find(([s]) => s === x)?.[2] ?? 99;
      const entree = changements.find(([, e]) => e === x)?.[2] ?? (onze.includes(x) ? 0 : 99);
      return minute >= entree && minute <= sortie;
    };

    const buts: [Fiche, number, Fiche | null][] =
      vedette && i === 0
        ? [
            [par(9), 34, par(10)],
            [par(10), 71, par(9)],
          ]
        : c.minutesButs(i, c.score[n]).map((minute) => {
            const candidats = [...onze, ...banc].filter((x) => x !== onze[0] && present(x, minute));
            const poids = candidats.map((x) => POIDS_BUT[surFeuille(x).numero] ?? 0.4);
            const choisir = (exclu?: Fiche) => {
              let reste = alea() * poids.reduce((s, w, y) => s + (candidats[y] === exclu ? 0 : w), 0);
              return candidats.find((x, y) => x !== exclu && (reste -= poids[y]) <= 0) ?? candidats.find((x) => x !== exclu)!;
            };
            const buteur = choisir();
            return [buteur, minute, alea() < 0.65 ? choisir(buteur) : null];
          });
    for (const [buteur, minute, passeur] of buts)
      f.buteurs.push({
        equipe: nomEquipe(i),
        licence: buteur.licence,
        buteur: complet(buteur),
        numero: surFeuille(buteur).numero,
        type_but: "But",
        action: passeur ? "Passe" : "Action individuelle",
        passeur: passeur ? complet(passeur) : null,
        minute,
        arret: 0,
      });

    // Sud-Lac prend plus de cartons que les autres : le rapport d'avant-match le montre.
    const nbCartons = vedette ? (i === 0 ? 1 : 2) : Math.floor(alea() * (i === 7 ? 4 : 2.4));
    const averti = new Set<Fiche>();
    for (let x = 0; x < nbCartons; x++) {
      const joueur = vedette && i === 0 ? par(4) : onze[1 + Math.floor(alea() * 10)];
      if (averti.has(joueur)) continue;
      averti.add(joueur);
      const sortie = changements.find(([s]) => s === joueur)?.[2] ?? 90;
      const rouge = !vedette && i !== 0 && c.j < p.scores.length - 1 && !changements.some(([s]) => s === joueur) && alea() < 0.06;
      f.cartons.push({
        equipe: nomEquipe(i),
        licence: joueur.licence,
        joueur: complet(joueur),
        numero: surFeuille(joueur).numero,
        motif: rouge ? MOTIF_ROUGE : MOTIFS_JAUNES[Math.floor(alea() * MOTIFS_JAUNES.length)],
        couleur: rouge ? "rouge" : "jaune",
        minute: vedette && i === 0 ? 58 : rouge ? 88 : 15 + Math.floor(alea() * (sortie - 16)),
        arret: 0,
      });
    }
  });
  f.buteurs.sort((x, y) => x.minute - y.minute);
  return f;
}
