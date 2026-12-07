import { join } from "node:path";

import { ALL_ENTITIES } from "@/database/entities";
import { connexionPostgres, hoteDe, lireCertificat, MIGRATIONS, modeSsl, optionsSsl, urlSansParametresTls } from "@/database/postgres";

const CA_PEM = "-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----";

describe("modeSsl", () => {
  it("base locale : pas de chiffrement ; base distante : chiffre par defaut", () => {
    expect(modeSsl("postgres://u:p@localhost:5432/foot", {})).toBe("off");
    expect(modeSsl("postgres://u@127.0.0.1/foot", {})).toBe("off");
    expect(modeSsl("postgres://postgres.abcd:pw@aws-0-eu-west-3.pooler.supabase.com:5432/postgres", {})).toBe("require");
  });

  it("DB_SSL l'emporte, sans casse ; une valeur inconnue est refusee plutot qu'ignoree", () => {
    expect(modeSsl("postgres://u@localhost/foot", { DB_SSL: "Require" })).toBe("require");
    expect(modeSsl("postgres://u@db.exemple.fr/foot", { DB_SSL: "off" })).toBe("off");
    expect(modeSsl("postgres://u@db.exemple.fr/foot", { DB_SSL: "verify" })).toBe("verify");
    expect(() => modeSsl("postgres://u@db.exemple.fr/foot", { DB_SSL: "oui" })).toThrow(/off.*require.*verify.*require-insecure/s);
  });

  it("require-insecure est reconnu, sans casse", () => {
    expect(modeSsl("postgres://u@db.exemple.fr/foot", { DB_SSL: "require-insecure" })).toBe("require-insecure");
    expect(modeSsl("postgres://u@db.exemple.fr/foot", { DB_SSL: "Require-Insecure" })).toBe("require-insecure");
  });

  it("URL illisible : on chiffre par prudence (l'erreur viendra de la connexion) ; socket Unix : en local", () => {
    expect(hoteDe("pas une url")).toBeNull();
    expect(modeSsl("pas une url", {})).toBe("require");
    expect(modeSsl("postgres:///foot?host=/var/run/postgresql", {})).toBe("off");
  });
});

describe("optionsSsl / lireCertificat", () => {
  it("off, require (verifie), verify (avec l'autorite), require-insecure (sans verification)", () => {
    expect(optionsSsl("off")).toBe(false);
    expect(optionsSsl("require")).toEqual({ rejectUnauthorized: true });
    expect(optionsSsl("verify", "PEM")).toEqual({ rejectUnauthorized: true, ca: "PEM" });
    expect(optionsSsl("require-insecure")).toEqual({ rejectUnauthorized: false });
  });

  it("require verifie toujours le certificat et ajoute l'autorite quand elle est fournie", () => {
    expect(optionsSsl("require", "PEM")).toEqual({ rejectUnauthorized: true, ca: "PEM" });
    expect(optionsSsl("require")).toMatchObject({ rejectUnauthorized: true });
  });

  it("verify sans certificat : erreur explicite, jamais une verification silencieusement desactivee", () => {
    expect(() => optionsSsl("verify")).toThrow(/DB_SSL_CA/);
  });

  it("certificat en clair (retours a la ligne echappes d'une variable d'hebergeur) ou lu depuis un fichier", () => {
    expect(lireCertificat("-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----")).toBe(
      "-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----",
    );
    expect(lireCertificat("/etc/ssl/supabase.crt", (chemin) => `contenu de ${chemin}`)).toBe("contenu de /etc/ssl/supabase.crt");
    expect(lireCertificat("   ")).toBeUndefined();
    expect(lireCertificat(undefined)).toBeUndefined();
  });
});

describe("connexionPostgres", () => {
  it("sans DATABASE_URL : erreur claire", () => {
    expect(() => connexionPostgres({})).toThrow(/DATABASE_URL/);
  });

  it("jamais de synchronize ; migrations appliquees au demarrage sauf demande contraire", () => {
    const base = connexionPostgres({ DATABASE_URL: "postgres://u@db.exemple.fr/foot" });
    expect(base).toMatchObject({ type: "postgres", synchronize: false, migrationsRun: true, ssl: { rejectUnauthorized: true } });
    expect(connexionPostgres({ DATABASE_URL: "postgres://u@db.exemple.fr/foot", DB_MIGRATIONS_RUN: "false" }).migrationsRun).toBe(false);
  });

  it("hote distant sans DB_SSL : verification activee ; DB_SSL_CA transmis a require", () => {
    const url = "postgres://u@db.exemple.fr/foot";
    expect(connexionPostgres({ DATABASE_URL: url }).ssl).toMatchObject({ rejectUnauthorized: true });
    expect(connexionPostgres({ DATABASE_URL: url, DB_SSL: "require", DB_SSL_CA: CA_PEM }).ssl).toEqual({
      rejectUnauthorized: true,
      ca: CA_PEM,
    });
  });

  it("base locale sans DB_SSL, ou DB_SSL=off : pas de TLS", () => {
    expect(connexionPostgres({ DATABASE_URL: "postgres://u@localhost/foot" }).ssl).toBe(false);
    expect(connexionPostgres({ DATABASE_URL: "postgres://u@db.exemple.fr/foot", DB_SSL: "off" }).ssl).toBe(false);
  });

  it("verify sans DB_SSL_CA : erreur explicite ; avec : verification et autorite", () => {
    const url = "postgres://u@db.exemple.fr/foot";
    expect(() => connexionPostgres({ DATABASE_URL: url, DB_SSL: "verify" })).toThrow(/DB_SSL_CA/);
    expect(connexionPostgres({ DATABASE_URL: url, DB_SSL: "verify", DB_SSL_CA: CA_PEM }).ssl).toEqual({
      rejectUnauthorized: true,
      ca: CA_PEM,
    });
  });

  it("require-insecure : sans verification hors production, refuse en production", () => {
    const url = "postgres://u@db.exemple.fr/foot";
    expect(connexionPostgres({ DATABASE_URL: url, DB_SSL: "require-insecure" }).ssl).toEqual({ rejectUnauthorized: false });
    expect(connexionPostgres({ DATABASE_URL: url, DB_SSL: "require-insecure", NODE_ENV: "development" }).ssl).toEqual({
      rejectUnauthorized: false,
    });
    expect(() => connexionPostgres({ DATABASE_URL: url, DB_SSL: "require-insecure", NODE_ENV: "production" })).toThrow(/require-insecure/);
  });

  it("production : require et verify restent autorises", () => {
    const url = "postgres://u@db.exemple.fr/foot";
    expect(connexionPostgres({ DATABASE_URL: url, NODE_ENV: "production" }).ssl).toMatchObject({ rejectUnauthorized: true });
    expect(connexionPostgres({ DATABASE_URL: url, DB_SSL: "verify", DB_SSL_CA: CA_PEM, NODE_ENV: "production" }).ssl).toMatchObject({
      rejectUnauthorized: true,
    });
  });

  it("DB_SSL invalide : erreur listant les valeurs valides", () => {
    expect(() => connexionPostgres({ DATABASE_URL: "postgres://u@db.exemple.fr/foot", DB_SSL: "nope" })).toThrow(/require-insecure/);
  });

  it("taille du pool reglable ; entites et generateur d'identifiants toujours declares", () => {
    const o = connexionPostgres({ DATABASE_URL: "postgres://u@localhost/foot", DB_POOL_MAX: "4" });
    expect(o.extra).toEqual({ max: 4 });
    expect((o.entities as unknown[]).length).toBe(ALL_ENTITIES.length);
    expect(o.subscribers).toHaveLength(1);
  });
});

describe("urlSansParametresTls", () => {
  it("retire les parametres TLS (cles insensibles a la casse, ou encodees) et garde le reste a l'identique", () => {
    const base = "postgres://u:p%40ss%3Aw%2Frd!@db.exemple.fr:5432/foot";
    expect(urlSansParametresTls(`${base}?sslmode=require&application_name=foot&sslrootcert=x`)).toBe(`${base}?application_name=foot`);
    expect(urlSansParametresTls(`${base}?SSLMode=no-verify&ssl=true&sslcert=a&sslkey=b&uselibpqcompat=true&x=1`)).toBe(`${base}?x=1`);
    expect(urlSansParametresTls(`${base}?%73slmode=disable&x=1`)).toBe(`${base}?x=1`);
    expect(urlSansParametresTls(`${base}?x=1&sslmode=require#frag`)).toBe(`${base}?x=1#frag`);
  });

  it("supprime le ? quand il ne reste aucun parametre ; URL sans requete inchangee", () => {
    expect(urlSansParametresTls("postgres://u@db.exemple.fr/foot?sslmode=require")).toBe("postgres://u@db.exemple.fr/foot");
    expect(urlSansParametresTls("postgres://u@db.exemple.fr/foot?sslmode=require#f")).toBe("postgres://u@db.exemple.fr/foot#f");
    expect(urlSansParametresTls("postgres://u:p%23w@db.exemple.fr/foot")).toBe("postgres://u:p%23w@db.exemple.fr/foot");
  });
});

describe("connexionPostgres : parametres TLS de l'URL", () => {
  it("mode non off : url nettoyee, verification activee, sans erreur", () => {
    const o = connexionPostgres({ DATABASE_URL: "postgres://u@db.exemple.fr/foot?sslmode=no-verify", DB_SSL: "require" });
    expect(o).toMatchObject({ url: "postgres://u@db.exemple.fr/foot", ssl: { rejectUnauthorized: true } });
    const p = connexionPostgres({ DATABASE_URL: "postgres://u@db.exemple.fr/foot?sslmode=require&sslrootcert=x", DB_SSL: "require" });
    expect(p).toMatchObject({ url: "postgres://u@db.exemple.fr/foot", ssl: { rejectUnauthorized: true } });
  });

  it("mode off (hote local) : url laissee intacte", () => {
    const url = "postgres://u@localhost/foot?sslmode=disable";
    expect(connexionPostgres({ DATABASE_URL: url })).toMatchObject({ url, ssl: false });
  });

  it("NODE_ENV est normalise (espaces, casse) avant le refus de require-insecure", () => {
    const url = "postgres://u@db.exemple.fr/foot";
    for (const NODE_ENV of [" Production ", "PRODUCTION"]) {
      expect(() => connexionPostgres({ DATABASE_URL: url, DB_SSL: "require-insecure", NODE_ENV })).toThrow(/require-insecure/);
    }
  });
});

describe("MIGRATIONS", () => {
  it("ne charge que les fichiers horodates : migrations.pg.spec.ts, a cote, ne doit jamais etre pris pour une migration", () => {
    expect(MIGRATIONS).toHaveLength(1);
    expect(MIGRATIONS[0].endsWith(join("migrations", "[0-9]*.{ts,js}"))).toBe(true);
  });
});
