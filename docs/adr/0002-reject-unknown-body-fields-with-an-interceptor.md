# 0002. Reject unknown body fields with a route-level interceptor

- Status: accepted
- Date: 2026-12-02
- Related: #38

## Context

The global `ValidationPipe` runs with `whitelist: true` and `forbidNonWhitelisted: false`, so unknown body fields are silently stripped. Pipes declared on a route or parameter run after the global pipe and only see the already stripped body. A route-level `ValidationPipe({ forbidNonWhitelisted: true })` therefore never rejects anything.

`POST /joueurs/equipe/{id}/create` needs to reject a client-supplied `id` (an existing player could be overwritten) instead of ignoring it silently.

## Decision

Interceptors run before pipes and see the raw body. For routes that must refuse unknown fields, use `@UseInterceptors(CorpsStrict(SomeDto))` (`src/common/corps-strict.interceptor.ts`). It compares the raw body keys with the class-validator properties of the DTO and returns 400 with a count only, never key names or values. A body that is not a plain object (null, array, string) is rejected too. The global pipe stays unchanged and still validates types and rules.

## Alternatives considered

- **Route-level `ValidationPipe` with `forbidNonWhitelisted`**: ineffective, the global pipe strips the fields first.
- **Set `forbidNonWhitelisted: true` globally**: would reject extra fields on every route and break existing clients.
- **Ignore unknown fields silently**: safe for this bug but gives the client no signal.

## Consequences

- A DTO property without any class-validator decorator is treated as unknown by the interceptor: every DTO property used with it needs a decorator.
- Other write routes with a sensitive body can adopt the same interceptor one by one.
