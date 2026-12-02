// src/openapi/generate.ts
//
// `npm run openapi:generate` : ecrit openapi.json a la racine de l'API. L'application est creee en mode `preview`
// (Nest ne cree aucun provider) : pas de connexion a la base, pas de reseau, et aucun des amorcages de main.ts
// (compte administrateur, saisons, reconciliation des equipes) n'est execute.

import "reflect-metadata";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "../app.module";
import { creerDocumentOpenApi } from "./openapi";

async function generer() {
  const app = await NestFactory.create(AppModule, { preview: true, logger: false });
  const doc = creerDocumentOpenApi(app);
  const sortie = join(__dirname, "..", "..", "openapi.json");
  writeFileSync(sortie, JSON.stringify(doc, null, 2) + "\n");
  await app.close();
  console.log(`openapi.json : ${Object.keys(doc.paths).length} chemins -> ${sortie}`);
}
generer().catch((e) => {
  console.error(e);
  process.exit(1);
});
