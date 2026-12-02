---
paths:
  - "foot-analytics-fullstack/foot-analytics-api/src/**/*.ts"
  - "foot-analytics-fullstack/foot-analytics-api/test/**/*.ts"
---

# NestJS conventions

- One feature module per domain (`<domain>.module.ts`, `<domain>.controller.ts`, `<domain>.service.ts`, `dto/`, `entities/`). Follow the structure of the existing modules first; these rules only fill gaps.
- Controllers are thin: parse, validate, call one service method, map the result. Business logic lives in services; data access in repositories or the ORM layer.
- Every request body, query and param goes through a DTO with `class-validator` decorators. The global `ValidationPipe` uses `whitelist: true` and `forbidNonWhitelisted: true`; do not bypass it.
- Response DTOs are explicit. Never return an entity directly when it holds fields the client must not see.
- Document every route for OpenAPI with `@nestjs/swagger` decorators (`@ApiTags`, `@ApiOkResponse`, `@ApiProperty` on DTO fields). The generated OpenAPI document is the API contract.
- Errors: throw Nest HTTP exceptions (`NotFoundException`, `ConflictException`, `ForbiddenException`…) from services or map domain errors in a filter. Never leak stack traces or ORM messages.
- Auth: every non-public route is guarded. Public routes are marked explicitly (for example with a `@Public()` decorator), never by omission.
- Configuration comes from `ConfigService`, validated at startup. No `process.env` reads outside the config module.
- Dependency injection everywhere; no `new` of services, no module-level singletons.
- Tests: unit tests next to the code (`*.spec.ts`) with mocked providers; e2e tests with Supertest against the app module and a real test database when the project has one.

## Project-specific

- Feature modules live in `src/features/<domain>/` (French domain names: `joueurs`, `matchs`, `equipes`...). Tests mirror them in `test/features/`.
- The project does not use `@nestjs/swagger` yet: skip the OpenAPI decorator rule until the contract migration is done (see the project map).
- Tests run on in-memory SQLite by default and on Postgres when `TEST_DATABASE_URL` is set (CI runs both): keep queries portable.
