// src/features/fmi/lib/ocr-feuille.ts
//
// Lecture automatique d'une photo de feuille papier (OCR), faite ENTIEREMENT dans le navigateur (tesseract.js, WebAssembly) avec des
// fichiers servis par le site (public/ocr) : la photo n'est envoyee a aucun service. Le resultat n'est qu'une aide : l'ecriture a la
// main est mal lue, le formulaire est toujours relu par une personne.

import { NB_LIGNES, type FormulairePapier, type LigneJoueur } from "./feuille-papier";

export interface LectureFeuille {
  champs: Partial<Pick<FormulairePapier, "numeroMatch" | "date" | "heure" | "scoreRecevant" | "scoreVisiteur">>;
  recevante: Partial<LigneJoueur>[];
  visiteuse: Partial<LigneJoueur>[];
  /** Nombre de lignes de joueur reconnues (licence + nom). */
  nbJoueurs: number;
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Analyse le texte brut lu sur la photo. Tout ce qui n'est pas reconnu sans ambiguite est laisse vide. */
export function analyserTexte(texte: string): LectureFeuille {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const champs: LectureFeuille["champs"] = {};
  const joueurs: Partial<LigneJoueur>[] = [];

  for (const ligne of lignes) {
    const date = /\b(\d{2})[/.\-](\d{2})[/.\-](\d{4})\b/.exec(ligne);
    if (date && !champs.date) {
      const [, j, m, a] = date;
      if (Number(m) >= 1 && Number(m) <= 12 && Number(j) >= 1 && Number(j) <= 31) champs.date = `${a}-${m}-${j}`;
    }
    const heure = /\b([01]?\d|2[0-3])\s*[h:]\s*([0-5]\d)\b/i.exec(ligne.replace(date?.[0] ?? "", ""));
    if (heure && !champs.heure) champs.heure = `${heure[1].padStart(2, "0")}:${heure[2]}`;

    const huit = /\b(\d{8})\b/.exec(ligne);
    if (huit && /match|rencontre|n°|no\b/i.test(sansAccents(ligne)) && !champs.numeroMatch) {
      champs.numeroMatch = huit[1];
      continue;
    }

    // Ligne de joueur : [numero] licence NOM Prenom (6 a 12 chiffres pour la licence).
    const joueur = /^(?:(\d{1,2})\s+)?(\d{6,12})\s+([A-Za-zÀ-ÿ'’-]{2,})(?:\s+([A-Za-zÀ-ÿ'’-]{2,}))?/.exec(ligne);
    if (joueur) {
      joueurs.push({ numero: joueur[1], licence: joueur[2], nom: joueur[3].toUpperCase(), prenom: joueur[4] ?? "" });
      continue;
    }

    // Score : « 2 - 1 », sur une ligne sans date ni longue suite de chiffres.
    const score = /(?:^|\s)(\d{1,2})\s*[-–]\s*(\d{1,2})(?:\s|$)/.exec(ligne);
    if (score && !date && !/\d{5,}/.test(ligne) && champs.scoreRecevant === undefined) {
      champs.scoreRecevant = score[1];
      champs.scoreVisiteur = score[2];
    }
  }

  return {
    champs,
    // Le placement des deux equipes n'est pas garanti : les NB_LIGNES premiers joueurs vont a la recevante, le reste a la visiteuse.
    recevante: joueurs.slice(0, NB_LIGNES),
    visiteuse: joueurs.slice(NB_LIGNES, NB_LIGNES * 2),
    nbJoueurs: joueurs.length,
  };
}

/** Reporte la lecture sur un formulaire (sans ecraser ce qui est deja saisi). */
export function appliquerLecture(f: FormulairePapier, l: LectureFeuille): FormulairePapier {
  const c = structuredClone(f);
  for (const [k, v] of Object.entries(l.champs)) {
    if (v !== undefined && !(c as any)[k]) (c as any)[k] = v;
  }
  for (const [cote, lues] of [["recevante", l.recevante], ["visiteuse", l.visiteuse]] as const) {
    lues.forEach((lue, i) => {
      const cible = c[cote][i];
      if (!cible || cible.nom.trim()) return;
      if (lue.numero) cible.numero = lue.numero;
      cible.licence = lue.licence ?? "";
      cible.nom = lue.nom ?? "";
      cible.prenom = lue.prenom ?? "";
    });
  }
  return c;
}

/** Lit la photo dans le navigateur. Le moteur n'est charge qu'a la demande (poids du paquet). */
export async function lirePhoto(image: Blob, progression?: (pourcent: number) => void): Promise<LectureFeuille> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("fra", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
    gzip: true,
    cacheMethod: "none",
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") progression?.(Math.round(m.progress * 100));
    },
  });
  try {
    const { data } = await worker.recognize(image);
    return analyserTexte(data.text);
  } finally {
    await worker.terminate();
  }
}
