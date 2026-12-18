// src/features/fmi/lib/feuille-papier.ts
//
// Formulaire « feuille de match papier » : etat vide, avertissements de relecture et corps envoye a POST /fmi/papier.
// Fonctions pures, sans rien stocker : les noms saisis ne vont ni dans le stockage du navigateur ni dans l'adresse.

export type Carton = "" | "jaune" | "rouge";

export interface LigneJoueur {
  numero: string;
  licence: string;
  nom: string;
  prenom: string;
  capitaine: boolean;
  blesse: boolean;
  carton: Carton;
  minute: string;
}

export interface MembreBanc {
  nomComplet: string;
  licence: string;
  fonction: "D" | "E" | "M" | "R";
}

export interface Officiel {
  role: "centre" | "assistant1" | "assistant2";
  nomComplet: string;
  licence: string;
}

export interface FormulairePapier {
  numeroMatch: string;
  date: string;
  heure: string;
  competition: string;
  poule: string;
  journee: string;
  terrain: string;
  equipeRecevante: string;
  equipeVisiteuse: string;
  scoreRecevant: string;
  scoreVisiteur: string;
  recevante: LigneJoueur[];
  visiteuse: LigneJoueur[];
  bancRecevant: MembreBanc[];
  bancVisiteur: MembreBanc[];
  officiels: Officiel[];
}

/** La feuille papier compte 14 lignes par equipe : 11 titulaires puis 3 remplacants. */
export const NB_LIGNES = 14;
export const NB_TITULAIRES = 11;

export function ligneVide(numero: number): LigneJoueur {
  return { numero: String(numero), licence: "", nom: "", prenom: "", capitaine: false, blesse: false, carton: "", minute: "" };
}

export function formulaireVide(): FormulairePapier {
  const equipe = () => Array.from({ length: NB_LIGNES }, (_, i) => ligneVide(i + 1));
  const banc = (): MembreBanc[] => [{ nomComplet: "", licence: "", fonction: "E" }];
  return {
    numeroMatch: "", date: "", heure: "", competition: "", poule: "", journee: "", terrain: "",
    equipeRecevante: "", equipeVisiteuse: "", scoreRecevant: "", scoreVisiteur: "",
    recevante: equipe(), visiteuse: equipe(), bancRecevant: banc(), bancVisiteur: banc(),
    officiels: [
      { role: "centre", nomComplet: "", licence: "" },
      { role: "assistant1", nomComplet: "", licence: "" },
      { role: "assistant2", nomComplet: "", licence: "" },
    ],
  };
}

const rempli = (l: LigneJoueur) => l.nom.trim() !== "";
const entier = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : undefined);

/** Ce qui manque pour envoyer (bloquant) : le meme controle que l'API, pour le dire avant l'envoi. */
export function erreursBloquantes(f: FormulairePapier): string[] {
  const e: string[] = [];
  if (!/^\d{5,12}$/.test(f.numeroMatch.trim())) e.push("Numéro de match : 5 à 12 chiffres");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) e.push("Date du match manquante");
  if (f.equipeRecevante.trim().length < 2) e.push("Équipe recevante manquante");
  if (f.equipeVisiteuse.trim().length < 2) e.push("Équipe visiteuse manquante");
  for (const [libelle, v] of [["recevant", f.scoreRecevant], ["visiteur", f.scoreVisiteur]] as const) {
    const n = entier(v);
    if (n === undefined || n > 99) e.push(`Score ${libelle} : nombre de 0 à 99`);
  }
  for (const [cote, lignes] of [["recevante", f.recevante], ["visiteuse", f.visiteuse]] as const) {
    for (const l of lignes.filter(rempli)) {
      if (l.licence.trim() && !/^\d{6,12}$/.test(l.licence.trim())) e.push(`Licence invalide (équipe ${cote}, n° ${l.numero || "?"})`);
    }
  }
  return e;
}

/** Points a relire, non bloquants. */
export function avertissements(f: FormulairePapier): string[] {
  const w: string[] = [];
  for (const [cote, lignes] of [["recevante", f.recevante], ["visiteuse", f.visiteuse]] as const) {
    const remplies = lignes.filter(rempli);
    if (remplies.length < NB_TITULAIRES) w.push(`Équipe ${cote} : ${remplies.length} joueur(s) saisi(s), moins de onze`);
    const numeros = remplies.map((l) => l.numero.trim()).filter(Boolean);
    if (new Set(numeros).size !== numeros.length) w.push(`Équipe ${cote} : deux joueurs ont le même numéro`);
    if (remplies.length && remplies.filter((l) => l.capitaine).length !== 1) w.push(`Équipe ${cote} : un capitaine attendu`);
  }
  if (!f.officiels.some((o) => o.role === "centre" && o.nomComplet.trim())) w.push("Arbitre central non renseigné");
  return w;
}

function joueurs(lignes: LigneJoueur[]) {
  return lignes.map((l, position) => ({ l, position })).filter(({ l }) => rempli(l)).map(({ l, position }) => {
    const numero = entier(l.numero);
    const minute = entier(l.minute);
    return {
      ...(numero ? { numero } : {}),
      ...(l.licence.trim() ? { licence: l.licence.trim() } : {}),
      nom: l.nom.trim(),
      ...(l.prenom.trim() ? { prenom: l.prenom.trim() } : {}),
      // Les onze premieres lignes de la feuille sont les titulaires (selon la position sur la feuille, pas la ligne remplie).
      titulaire: position < NB_TITULAIRES,
      capitaine: l.capitaine,
      ...(l.carton ? { carton: l.carton } : {}),
      ...(l.carton && minute !== undefined ? { minuteCarton: minute } : {}),
      blesse: l.blesse,
    };
  });
}

const banc = (liste: MembreBanc[]) =>
  liste.filter((m) => m.nomComplet.trim()).map((m) => ({ nomComplet: m.nomComplet.trim(), ...(m.licence.trim() ? { licence: m.licence.trim() } : {}), fonction: m.fonction }));

export function versCorps(f: FormulairePapier) {
  const opt = (k: string, v: string) => (v.trim() ? { [k]: v.trim() } : {});
  return {
    numeroMatch: f.numeroMatch.trim(),
    date: f.date,
    ...opt("heure", f.heure),
    ...opt("competition", f.competition),
    ...opt("poule", f.poule),
    ...opt("journee", f.journee),
    ...opt("terrain", f.terrain),
    equipeRecevante: f.equipeRecevante.trim(),
    equipeVisiteuse: f.equipeVisiteuse.trim(),
    scoreRecevant: Number(f.scoreRecevant),
    scoreVisiteur: Number(f.scoreVisiteur),
    compoRecevante: joueurs(f.recevante),
    compoVisiteuse: joueurs(f.visiteuse),
    bancRecevant: banc(f.bancRecevant),
    bancVisiteur: banc(f.bancVisiteur),
    officiels: f.officiels
      .filter((o) => o.nomComplet.trim())
      .map((o) => ({ role: o.role, nomComplet: o.nomComplet.trim(), ...(o.licence.trim() ? { licence: o.licence.trim() } : {}) })),
  };
}
