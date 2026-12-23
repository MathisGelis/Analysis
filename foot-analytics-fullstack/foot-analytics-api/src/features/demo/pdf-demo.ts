// src/features/demo/pdf-demo.ts
//
// Ecrit une feuille de match d'EXEMPLE en PDF, que le vrai lecteur sait lire : des tableaux bordes, avec les memes intitules. Le document
// porte partout la mention « exemple fictif » et n'imite ni la mise en page ni les marques d'une feuille officielle.
// PDF minimal, sans dependance : du texte en Helvetica et des traits.

import type { CoteFeuille, FeuilleDemo } from "./feuilles-demo";

const LARGEUR = 595;
const HAUTEUR = 842;
const MARGE = 28;
const LIGNE = 15;

/** Texte d'un PDF : latin-1 (WinAnsi), parentheses et barres obliques inverses protegees. */
const texte = (s: string) => `(${s.replace(/[’]/g, "'").replace(/[\\()]/g, "\\$&")})`;

class Page {
  private ops: string[] = [];
  y = 40;

  ecrire(s: string, x: number, taille = 8, gras = false) {
    this.ops.push(`BT /${gras ? "F2" : "F1"} ${taille} Tf ${x} ${HAUTEUR - this.y} Td ${texte(s)} Tj ET`);
  }

  titre(s: string) {
    this.y += 22;
    this.ecrire(s, MARGE, 9, true);
    this.y += 6;
  }

  tableau(largeurs: number[], lignes: string[][]) {
    const utile = LARGEUR - 2 * MARGE;
    const total = largeurs.reduce((a, b) => a + b, 0);
    for (const ligne of lignes) {
      let x = MARGE;
      largeurs.forEach((l, i) => {
        const w = (l / total) * utile;
        this.ops.push(`${x.toFixed(1)} ${(HAUTEUR - this.y - LIGNE).toFixed(1)} ${w.toFixed(1)} ${LIGNE} re S`);
        if (ligne[i])
          this.ops.push(`BT /F1 7 Tf ${(x + 3).toFixed(1)} ${(HAUTEUR - this.y - LIGNE + 4.5).toFixed(1)} Td ${texte(ligne[i])} Tj ET`);
        x += w;
      });
      this.y += LIGNE;
    }
  }

  contenu = () => Buffer.from(`0.6 w 0.35 G\n${this.ops.join("\n")}`, "latin1");
}

function assembler(pages: Page[], titre: string): Buffer {
  const objets: Buffer[] = [];
  const obj = (corps: string | Buffer) => objets.push(Buffer.isBuffer(corps) ? corps : Buffer.from(corps, "latin1"));
  const premier = 5;
  obj("<< /Type /Catalog /Pages 2 0 R >>");
  obj(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${premier + 1 + i * 2} 0 R`).join(" ")}] >>`);
  obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  obj(`<< /Title ${texte(titre)} >>`);
  pages.forEach((p, i) => {
    const flux = p.contenu();
    obj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGEUR} ${HAUTEUR}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> ` +
        `/Contents ${premier + 2 + i * 2} 0 R >>`,
    );
    obj(Buffer.concat([Buffer.from(`<< /Length ${flux.length} >>\nstream\n`, "latin1"), flux, Buffer.from("\nendstream", "latin1")]));
  });
  const morceaux: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const positions: number[] = [];
  let taille = morceaux[0].length;
  const ajouter = (b: Buffer) => {
    morceaux.push(b);
    taille += b.length;
  };
  objets.forEach((o, i) => {
    positions.push(taille);
    ajouter(Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, "latin1"), o, Buffer.from("\nendobj\n", "latin1")]));
  });
  const table = positions.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("");
  const debut = taille;
  ajouter(
    Buffer.from(
      `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objets.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${debut}\n%%EOF\n`,
      "latin1",
    ),
  );
  return Buffer.concat(morceaux);
}

/** Met cote a cote les lignes de l'equipe recevante et de la visiteuse. */
function cotes(gauche: string[][], droite: string[][], n: number): string[][] {
  const vide = Array<string>(n).fill("");
  return Array.from({ length: Math.max(gauche.length, droite.length) }, (_, i) => [...(gauche[i] ?? vide), ...(droite[i] ?? vide)]);
}

export function pdfFeuilleDemo(f: FeuilleDemo): Buffer {
  const mention = "EXEMPLE FICTIF : clubs, joueurs et résultat inventés, document sans valeur officielle";
  const p1 = new Page();
  p1.ecrire("Feuille de match d'exemple", MARGE, 16, true);
  p1.y += 16;
  p1.ecrire(mention, MARGE, 9, true);
  p1.y += 16;
  p1.ecrire(`Information du Match N° ${f.numero_match} (${f.numero_affaire})`, MARGE, 9);
  p1.y += 8;
  p1.tableau(
    [44, 25, 6, 25],
    [
      [`Date : ${f.date} ${f.heure.replace(":", "h")}`, "Équipe recevante", "", "Équipe visiteuse"],
      [`Compétition : ${f.competition} / Poule ${f.poule}`, f.equipe_recevante, "", f.equipe_visiteuse],
      [`Terrain : ${f.terrain}`, "", "", ""],
      ["Résultat", String(f.score_recevant), "", String(f.score_visiteur)],
    ],
  );
  p1.titre("Officiels");
  const o = f.officiels.map((x) => [x.role, x.nom_complet, x.licence]);
  p1.tableau(
    [18, 20, 12, 18, 20, 12],
    [
      [...o[0], ...o[1]],
      [...o[2], "", "", ""],
    ],
  );

  p1.titre("Composition des équipes");
  p1.y += 8;
  p1.ecrire(`${f.equipe_recevante} - ${f.club_recevant_id}`, MARGE, 8, true);
  p1.ecrire(`${f.equipe_visiteuse} - ${f.club_visiteur_id}`, LARGEUR / 2 + 4, 8, true);
  p1.y += 6;
  const lignes = (l: FeuilleDemo["compo_recevante"], titulaire: boolean) =>
    l
      .filter((j) => j.titulaire === titulaire)
      .map((j) => [String(j.numero), `${j.nom} ${j.prenom}${j.capitaine ? " (Capitaine)" : ""}`, j.licence]);
  const compo = [5, 31, 14, 5, 31, 14];
  p1.tableau(compo, cotes(lignes(f.compo_recevante, true), lignes(f.compo_visiteuse, true), 3));
  p1.titre("Remplaçants");
  p1.tableau(compo, cotes(lignes(f.compo_recevante, false), lignes(f.compo_visiteuse, false), 3));
  p1.titre("Banc");
  const banc = (e: CoteFeuille) => f.encadrement.filter((x) => x.equipe === e).map((x) => [x.nom_complet, x.licence, x.fonction]);
  p1.tableau([30, 14, 6, 30, 14, 6], cotes(banc("recevante"), banc("visiteuse"), 3));

  const p2 = new Page();
  p2.ecrire(mention, MARGE, 9, true);
  p2.titre("Remplacements");
  const numero = new Map([...f.compo_recevante, ...f.compo_visiteuse].map((j) => [j.licence, `${j.numero} - ${j.nom}`]));
  const minute = (m: number, arret: number) => `${m}' + ${arret}'`;
  const changements = (e: CoteFeuille) =>
    f.remplacements
      .filter((r) => r.equipe === e)
      .map((r) => [
        r.sortant_licence,
        numero.get(r.sortant_licence)!,
        "",
        r.entrant_licence,
        numero.get(r.entrant_licence)!,
        minute(r.minute, r.arret),
      ]);
  const entete = ["N° licence", "Sortant", "", "N° licence", "Entrant", "Min (+)"];
  p2.tableau(
    [11, 15, 1.5, 11, 15, 9, 11, 15, 1.5, 11, 15, 9],
    [[...entete, ...entete], ...cotes(changements("recevante"), changements("visiteuse"), 6)],
  );
  const nomme = (licence: string, nom: string, n: number) => {
    const j = [...f.compo_recevante, ...f.compo_visiteuse].find((x) => x.licence === licence);
    return `${n} - ${j ? `${j.nom} ${j.prenom}` : nom}`;
  };
  p2.titre("Discipline");
  p2.tableau(
    [22, 12, 22, 34, 10],
    [
      ["Équipe", "N° licence", "Joueur", "Motif", "Min (+)"],
      ...f.cartons.map((c) => [c.equipe, c.licence, nomme(c.licence, c.joueur, c.numero), c.motif, minute(c.minute, c.arret)]),
    ],
  );
  p2.titre("Buteurs");
  p2.tableau(
    [22, 12, 20, 9, 15, 16, 10],
    [
      ["Équipe", "N° licence", "Joueur", "Type but", "Action précédente", "Passeur", "Min (+)"],
      ...f.buteurs.map((b) => [
        b.equipe,
        b.licence,
        nomme(b.licence, b.buteur, b.numero),
        b.type_but,
        b.action,
        b.passeur ?? "",
        minute(b.minute, b.arret),
      ]),
    ],
  );
  return assembler([p1, p2], "Feuille de match d'exemple, fictive");
}
