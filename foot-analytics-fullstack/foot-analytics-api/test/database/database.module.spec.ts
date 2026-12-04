import type { ConfigService } from "@nestjs/config";

import { DatabaseModule } from "@/database/database.module";

type Fabrique = { useFactory: (cfg: ConfigService) => Record<string, unknown> };

jest.mock("@nestjs/typeorm", () => ({
  TypeOrmModule: {
    forRootAsync: (options: Fabrique) => {
      (globalThis as { __optionsTypeOrm?: Fabrique }).__optionsTypeOrm = options;
      return { module: class FakeTypeOrm {} };
    },
  },
}));

function options(): Fabrique {
  return (globalThis as { __optionsTypeOrm?: Fabrique }).__optionsTypeOrm!;
}

function config(valeurs: Record<string, string>): ConfigService {
  return { get: (cle: string, defaut?: string) => valeurs[cle] ?? defaut } as unknown as ConfigService;
}

describe("DatabaseModule (fabrique de connexion)", () => {
  it("transmet NODE_ENV : require-insecure en production est refuse", () => {
    expect(DatabaseModule).toBeDefined();
    const base = { DB_TYPE: "postgres", DATABASE_URL: "postgres://u@db.exemple.fr/foot", DB_SSL: "require-insecure" };
    expect(() => options().useFactory(config({ ...base, NODE_ENV: "production" }))).toThrow(/require-insecure/);
    expect(options().useFactory(config({ ...base, NODE_ENV: "development" }))).toMatchObject({ ssl: { rejectUnauthorized: false } });
  });
});
