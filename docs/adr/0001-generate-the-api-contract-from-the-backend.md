# 0001. Generate the API contract from the backend

- Status: accepted
- Date: 2026-12-02
- Related: branch `chore/openapi-lint-dev-postgres`

## Context

The web client `src/shared/lib/api.ts` was written by hand and could drift from the NestJS controllers. The API had no lint or formatting tool, and no local Postgres setup, although production runs on PostgreSQL.

## Decision

- The API generates its contract with `@nestjs/swagger` and the Nest CLI plugin. `npm run openapi:generate` writes a deterministic `openapi.json` (built with `NestFactory.create(..., { preview: true })`, so no database is needed). It is committed and checked by `npm run openapi:check` in CI and `checks.sh`.
- The web app generates `src/shared/lib/api-schema.ts` with `openapi-typescript` and calls the API through `openapi-fetch`. The exported functions of `api.ts` keep their signatures. Operations whose response has no class (43, `ResultatLibreDto`) keep hand-written types cast at the boundary.
- Swagger UI is opt-in: `ENABLE_API_DOCS=true` and `NODE_ENV` not `production`. It is raw Express, outside the auth guards, so it must fail closed.
- The API uses ESLint (typescript-eslint, rules that fail on legacy code are warnings) and Prettier. Migrations are excluded from Prettier because they are never edited once on `develop`.
- `docker-compose.yml` in the API provides a local Postgres with the `foot_app` role.

## Alternatives considered

- **orval with TanStack Query**: replaces call sites and state handling, a much larger change.
- **Docs enabled whenever `NODE_ENV` is not production**: fails open on a missing or mistyped variable, rejected after the security review.
- **Typing the 43 free-form responses now**: needs return classes in the services, left for later.

## Consequences

- Any controller or DTO change requires `npm run openapi:generate` and `npm run api:generate`; CI fails otherwise.
- The 43 free-form operations still lack real response types in the contract.
- The web bundle grows by about 3 kB per route (`openapi-fetch`).
- Descriptions of the contract are only as good as the decorators; the contract test guards the public routes and the absence of password fields.
