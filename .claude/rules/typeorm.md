---
paths:
  - "foot-analytics-fullstack/foot-analytics-api/src/database/**/*.ts"
  - "foot-analytics-fullstack/foot-analytics-api/src/**/*.entity.ts"
  - "foot-analytics-fullstack/foot-analytics-api/src/**/*.repository.ts"
---

# TypeORM conventions

- `synchronize` stays `false` outside throwaway local databases. Schema changes go through migrations only.
- Generate migrations from entity changes with the project command (see the project map), then **read and clean** the generated file: remove unrelated drift, check `down()`.
- Never edit a migration that is already on `develop`. Fix forward with a new migration.
- Safe schema changes on filled tables: add a nullable column, backfill, then add `NOT NULL` or the unique constraint in a later migration.
- Index every foreign key used in joins or cascades, and every column used in new `WHERE`/`ORDER BY` clauses on large tables.
- Multi-write operations that must succeed together run in a transaction (`dataSource.transaction` or a query runner).
- Avoid N+1: load relations explicitly (`relations`, `leftJoinAndSelect`) or batch queries; never query inside a loop over results.
- Every list query is paginated (`take`/`skip` or cursor). No unbounded `find()` on growing tables.
- Use parameters in query builders (`where('user.id = :id', { id })`). Never interpolate values into SQL strings.
- Entity columns holding personal data are commented as such and follow the personal-data rules.

## Project-specific

- Migrations live in `src/database/migrations/` and must work on both SQLite and Postgres. Row-level security is enabled on every table (checked by `migrations.pg.spec.ts`): new tables need it too.
- Entities are registered in `src/database/entities.ts`.
