// scripts/copier-ocr.mjs
//
// Copie dans public/ocr/ les fichiers de la lecture automatique des feuilles papier (tesseract.js : moteur WebAssembly + langue
// francaise). Ils sont servis par notre propre site : la photo n'est lue que dans le navigateur et aucun service externe n'est appele.
// Lance apres `npm ci` ; public/ocr/ n'est pas versionne.

import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(racine, "public", "ocr");
const modules = join(racine, "node_modules");
const sources = [
  join(modules, "tesseract.js", "dist"),
  join(modules, "tesseract.js-core"),
  join(modules, "@tesseract.js-data", "fra", "4.0.0_best_int"),
];

if (!existsSync(join(modules, "tesseract.js"))) process.exit(0); // dependances de developpement absentes : rien a copier

mkdirSync(dest, { recursive: true });
const voulus = (nom) => nom === "worker.min.js" || /^tesseract-core.*lstm.*\.(js|wasm)$/.test(nom) || nom === "fra.traineddata.gz";
for (const dossier of sources) {
  if (!existsSync(dossier)) continue;
  for (const nom of readdirSync(dossier).filter(voulus)) copyFileSync(join(dossier, nom), join(dest, nom));
}
