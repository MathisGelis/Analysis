// src/openapi/generate.ts
//
// `npm run openapi:generate` : ecrit openapi.json a la racine de l'API. L'application est creee en mode `preview`
// (Nest ne cree aucun provider) : pas de connexion a la base, pas de reseau, et aucun des amorcages de main.ts
// (compte administrateur, saisons, reconciliation des equipes) n'est execute.

import "reflect-metadata";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "../app.module";
import { creerDocumentOpenApi } from "./openapi";

async function generer() {
  const app = await NestFactory.create(AppModule, { preview: true, logger: false });
  const doc = creerDocumentOpenApi(app);
  // OPENAPI_OUT (ou 1er argument) : autre destination, utilisee par `npm run openapi:check`.
  const autre = process.env.OPENAPI_OUT || process.argv[2];
  const sortie = autre ? resolve(autre) : join(__dirname, "..", "..", "openapi.json");
  writeFileSync(sortie, JSON.stringify(doc, null, 2) + "\n");
  await app.close();
  console.log(`openapi : ${Object.keys(doc.paths).length} chemins -> ${sortie}`);
}
generer().catch((e) => {
  console.error(e);
  process.exit(1);
});
