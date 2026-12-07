// src/database/postgres.ts
//
// Connexion Postgres (Supabase ou autre), partagee par l'application et la ligne de commande des migrations.
//
// Variables : DATABASE_URL (obligatoire), DB_SSL (off | require | verify | require-insecure), DB_SSL_CA (certificat PEM ou
// chemin, obligatoire pour verify, optionnel pour require), DB_POOL_MAX, DB_MIGRATIONS_RUN (false pour ne pas migrer au demarrage).
// Chez Supabase, utiliser le pooler en mode "session" (port 5432) ou la connexion directe, pas le mode
// "transaction" (6543) : les migrations et les transactions TypeORM supposent une session stable.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PostgresConnectionOptions } from "typeorm/driver/postgres/PostgresConnectionOptions";

import { OPTIONS_ENTITES } from "./entities";

export type ModeSsl = "off" | "require" | "verify" | "require-insecure";

const MODES_SSL: readonly ModeSsl[] = ["off", "require", "verify", "require-insecure"];

const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "::1", "[::1]", ""]);

/** Hote d'une URL de connexion : vide pour une socket Unix, null si l'URL est illisible. */
export function hoteDe(url: string | undefined): string | null {
  try {
    return new URL(url ?? "").hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * off : base locale (aucun chiffrement). require : chiffre et verifie le certificat du serveur, avec DB_SSL_CA si
 * elle est definie, sinon avec les autorites de confiance du systeme. verify : comme require, mais DB_SSL_CA est
 * obligatoire. require-insecure : chiffre sans verifier le certificat (ancien comportement de require, expose a
 * l'interception) ; refuse en production par connexionPostgres.
 * Sans reglage explicite : off pour une base locale, require (donc verifie) pour toute autre.
 */
export function modeSsl(url: string | undefined, env: Record<string, string | undefined>): ModeSsl {
  const demande = (env.DB_SSL ?? "").trim().toLowerCase();
  const mode = MODES_SSL.find((m) => m === demande);
  if (mode) return mode;
  if (demande) {
    throw new Error(`DB_SSL doit valoir off, require, verify ou require-insecure (recu : "${env.DB_SSL}")`);
  }
  // Hote inconnu (URL illisible) : on chiffre, la connexion echouera de toute facon si l'URL est fausse.
  const hote = hoteDe(url);
  return hote !== null && HOTES_LOCAUX.has(hote) ? "off" : "require";
}

/** Certificat PEM, donne en clair (variable d'environnement d'un hebergeur) ou sous forme de chemin de fichier. */
export function lireCertificat(
  valeur: string | undefined,
  lire: (chemin: string) => string = (c) => readFileSync(c, "utf8"),
): string | undefined {
  const v = valeur?.trim();
  if (!v) return undefined;
  return v.includes("-----BEGIN") ? v.replace(/\\n/g, "\n") : lire(v);
}

export function optionsSsl(mode: ModeSsl, ca?: string): PostgresConnectionOptions["ssl"] {
  if (mode === "off") return false;
  if (mode === "require-insecure") return { rejectUnauthorized: false };
  if (mode === "require") return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
  if (!ca) throw new Error("DB_SSL=verify demande le certificat de l'autorite dans DB_SSL_CA (PEM ou chemin)");
  return { rejectUnauthorized: true, ca };
}

/**
 * Dossier des migrations : src/database/migrations en ts-node et Jest, dist/database/migrations une fois compile.
 * Seuls les fichiers qui commencent par l'horodatage sont des migrations.
 */
export const MIGRATIONS = [join(__dirname, "migrations", "[0-9]*.{ts,js}")];

const PARAMETRES_TLS = new Set(["sslmode", "ssl", "sslrootcert", "sslcert", "sslkey", "uselibpqcompat"]);

/**
 * Retire de l'URL les parametres TLS (sslmode, ssl, sslrootcert, sslcert, sslkey, uselibpqcompat) : pg les applique
 * apres l'option `ssl` et pourraient desactiver la verification. Seule la chaine de requete brute est modifiee
 * (le reste de l'URL, mot de passe compris, reste identique) ; les autres parametres sont conserves.
 */
export function urlSansParametresTls(url: string): string {
  const debutRequete = url.indexOf("?");
  if (debutRequete === -1) return url;
  const finRequete = url.indexOf("#", debutRequete);
  const requete = url.slice(debutRequete + 1, finRequete === -1 ? undefined : finRequete);
  const reste = finRequete === -1 ? "" : url.slice(finRequete);
  const gardes = requete.split("&").filter((p) => {
    if (!p) return false;
    let cle = p.split("=")[0];
    try {
      cle = decodeURIComponent(cle);
    } catch {
      // cle illisible : comparee telle quelle
    }
    return !PARAMETRES_TLS.has(cle.trim().toLowerCase());
  });
  return url.slice(0, debutRequete) + (gardes.length ? `?${gardes.join("&")}` : "") + reste;
}

export function connexionPostgres(env: Record<string, string | undefined> = process.env): PostgresConnectionOptions {
  const url = env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL est obligatoire quand DB_TYPE=postgres");
  const mode = modeSsl(url, env);
  if (mode === "require-insecure" && (env.NODE_ENV ?? "").trim().toLowerCase() === "production") {
    throw new Error(
      "DB_SSL=require-insecure (certificat non verifie) est interdit en production : utiliser DB_SSL=require ou verify avec DB_SSL_CA",
    );
  }
  return {
    type: "postgres",
    url: mode === "off" ? url : urlSansParametresTls(url),
    ssl: optionsSsl(mode, lireCertificat(env.DB_SSL_CA)),
    ...OPTIONS_ENTITES,
    // Le schema ne change que par migration : jamais de synchronisation automatique sur une vraie base.
    synchronize: false,
    migrations: MIGRATIONS,
    migrationsRun: env.DB_MIGRATIONS_RUN !== "false",
    extra: { max: Number(env.DB_POOL_MAX ?? 10) },
  };
}
