// src/openapi/openapi.ts
//
// Configuration OpenAPI partagee entre le serveur (Swagger UI hors production) et le generateur d'`openapi.json`.
// Aucune route, aucun DTO ni aucun code de statut n'est modifie ici : uniquement de la description.

import type { INestApplication } from "@nestjs/common";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import helmet from "helmet";
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from "@nestjs/swagger";

export const CHEMIN_DOCS = "api/docs";

/** Les operations et les schemas sont tries pour que deux generations successives donnent le meme fichier. */
function trier<T>(valeur: T): T {
  if (Array.isArray(valeur)) return valeur.map(trier) as unknown as T;
  if (valeur && typeof valeur === "object") {
    const sortie: Record<string, unknown> = {};
    for (const cle of Object.keys(valeur).sort()) sortie[cle] = trier((valeur as Record<string, unknown>)[cle]);
    return sortie as T;
  }
  return valeur;
}

/** Jeton Bearer exige partout (guard global JwtAuthGuard), sauf sur les operations marquees @Public(). */
function appliquerSecurite(doc: OpenAPIObject): void {
  for (const chemin of Object.values(doc.paths)) {
    for (const operation of Object.values(chemin) as Array<Record<string, unknown>>) {
      if (!operation || typeof operation !== "object") continue;
      operation.security = operation["x-public"] ? [] : [{ bearer: [] }];
      delete operation["x-public"];
    }
  }
}

export function creerDocumentOpenApi(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle("Foot Analytics API")
    .setDescription("API du back-office Foot Analytics. Authentification par jeton Bearer (JWT) ; les routes @Public() font exception.")
    .setVersion("0.1.0")
    .addBearerAuth({ type: "http", scheme: "bearer", bearerFormat: "JWT" }, "bearer")
    .build();
  const doc = SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controleur, methode) => `${controleur.replace(/Controller$/, "")}_${methode}`,
  });
  appliquerSecurite(doc);
  // Resultats calcules a la forme libre : un objet quelconque, nomme pour que le client genere ne retombe pas sur `unknown`.
  if (doc.components?.schemas?.ResultatLibreDto) {
    doc.components.schemas.ResultatLibreDto = {
      type: "object",
      additionalProperties: true,
      description: "Objet JSON dont la forme n'est pas figee.",
    };
  }
  return trier(doc);
}

/** Opt-in (ENABLE_API_DOCS=true) et jamais en production. La documentation n'existe pas sinon : ni l'interface, ni le JSON (la route n'est pas montee, donc 404). */
export const docsActives = (env: NodeJS.ProcessEnv = process.env): boolean =>
  env.ENABLE_API_DOCS === "true" && env.NODE_ENV !== "production";

/**
 * Helmet de l'application. Swagger UI charge des scripts et styles en ligne que la CSP par defaut bloque : seule la route
 * de documentation recoit une CSP assouplie, toutes les autres gardent celle de Helmet. En production, Helmet seul.
 */
export function helmetApi(avecDocs: boolean = docsActives()): RequestHandler {
  const strict = helmet();
  if (!avecDocs) return strict;
  const docs = helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "script-src": ["'self'", "'unsafe-inline'"],
        "style-src": ["'self'", "'unsafe-inline'", "https:"],
        "img-src": ["'self'", "data:", "https:"],
        "upgrade-insecure-requests": null,
      },
    },
  });
  return (req: Request, res: Response, next: NextFunction) =>
    (req.path === `/${CHEMIN_DOCS}` || req.path.startsWith(`/${CHEMIN_DOCS}/`) || req.path.startsWith(`/${CHEMIN_DOCS}-`) ? docs : strict)(
      req,
      res,
      next,
    );
}

/** Monte Swagger UI (et son JSON) sur /api/docs, hors production uniquement. */
export function monterDocs(app: INestApplication): void {
  if (!docsActives()) return;
  SwaggerModule.setup(CHEMIN_DOCS, app, creerDocumentOpenApi(app));
}
