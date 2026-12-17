// src/features/droits/retirer-nom.ts
//
// Retire le nom d'une personne d'un texte libre (bilans, observations, rapports de scouting) : « Prenom NOM » et « NOM Prenom »,
// sans tenir compte de la casse ni des accents, et seulement en mots entiers (« Lou Martin » ne touche pas « Lou Martinez »).
// Un nom de famille seul n'est PAS retire : il ressemble trop a d'autres mots et a d'autres personnes (exception documentee).
// Fonctions pures.

/** Lettres que l'Unicode ne decompose pas en lettre + accent. */
const A_PLAT: Record<string, string> = { Ø: "O", ø: "O", Ł: "L", ł: "L", ß: "S", Đ: "D", đ: "D", Æ: "A", æ: "A", Œ: "O", œ: "O" };
/** Une lettre sans accent, en majuscule, de meme longueur que l'originale (pour garder les memes positions) ; tout espace devient « » . */
const lettre = (c: string): string => (/\s/.test(c) ? " " : (A_PLAT[c] ?? (c.normalize("NFD")[0] ?? c).toUpperCase()[0] ?? c));
const plat = (s: string): string => Array.from(s, lettre).join("");
const estMot = (c: string | undefined): boolean => !!c && /[A-Z0-9]/.test(c);

/** La forme (mots separes par un ou plusieurs espaces) commence-t-elle en `i` ? Renvoie la fin, ou -1. */
function finDeForme(flat: string, i: number, mots: string[]): number {
  let pos = i;
  for (let k = 0; k < mots.length; k++) {
    if (k > 0) {
      if (flat[pos] !== " ") return -1;
      while (flat[pos] === " ") pos++;
    }
    if (flat.slice(pos, pos + mots[k].length) !== mots[k]) return -1;
    pos += mots[k].length;
  }
  return pos;
}

export const REMPLACEMENT = "Anonyme";

/** Les formes ecrites d'un nom : « Prenom NOM » et « NOM Prenom ». */
export function formesDuNom(nom: string | null | undefined, prenom: string | null | undefined): string[] {
  const n = (nom ?? "").trim();
  const p = (prenom ?? "").trim();
  if (!n || !p) return []; // sans prenom, un nom seul ne se reconnait pas
  return [`${p} ${n}`, `${n} ${p}`];
}

/** Remplace chaque forme du nom par « Anonyme ». Renvoie le texte et le nombre de remplacements. */
export function retirerNom(texte: string, formes: string[]): { texte: string; nombre: number } {
  if (!texte || formes.length === 0) return { texte, nombre: 0 };
  const source = Array.from(texte);
  const flat = plat(texte);
  const trouves: { debut: number; fin: number }[] = [];
  for (const forme of formes.map(plat).filter(Boolean)) {
    const mots = forme.split(" ").filter(Boolean);
    if (mots.length === 0) continue;
    for (let i = flat.indexOf(mots[0]); i >= 0; i = flat.indexOf(mots[0], i + 1)) {
      const fin = finDeForme(flat, i, mots);
      if (fin > 0 && !estMot(flat[i - 1]) && !estMot(flat[fin])) trouves.push({ debut: i, fin });
    }
  }
  if (trouves.length === 0) return { texte, nombre: 0 };
  trouves.sort((a, b) => a.debut - b.debut);
  const sortie: string[] = [];
  let curseur = 0;
  let nombre = 0;
  for (const t of trouves) {
    if (t.debut < curseur) continue; // chevauchement : deja remplace
    sortie.push(source.slice(curseur, t.debut).join(""), REMPLACEMENT);
    curseur = t.fin;
    nombre++;
  }
  sortie.push(source.slice(curseur).join(""));
  return { texte: sortie.join(""), nombre };
}

/** Pareil sur une valeur JSON quelconque : chaque chaine est traitee, la forme est conservee. */
export function retirerNomDe<T>(valeur: T, formes: string[]): { valeur: T; nombre: number } {
  if (typeof valeur === "string") {
    const r = retirerNom(valeur, formes);
    return { valeur: r.texte as unknown as T, nombre: r.nombre };
  }
  if (Array.isArray(valeur)) {
    let nombre = 0;
    const liste = valeur.map((v) => {
      const r = retirerNomDe(v, formes);
      nombre += r.nombre;
      return r.valeur;
    });
    return { valeur: liste as unknown as T, nombre };
  }
  if (valeur && typeof valeur === "object") {
    let nombre = 0;
    const objet: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valeur as Record<string, unknown>)) {
      const r = retirerNomDe(v, formes);
      nombre += r.nombre;
      objet[k] = r.valeur;
    }
    return { valeur: objet as unknown as T, nombre };
  }
  return { valeur, nombre: 0 };
}
