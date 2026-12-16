---
paths:
  - "foot-analytics-fullstack/foot-analytics-web/src/**/*.ts"
  - "foot-analytics-fullstack/foot-analytics-web/src/**/*.tsx"
---

# React web conventions (Vite or Next.js)

- Function components and hooks only. Components stay small; logic moves to custom hooks.
- Next.js App Router: server components by default; add `"use client"` only where interactivity requires it. Data fetching for pages happens on the server when possible.
- Server state through the project's data layer (TanStack Query, SWR or server components) and the typed API client generated from the OpenAPI contract. No ad-hoc `fetch` in components.
- Every async view renders loading, empty, error and success states. Error boundaries around route segments.
- Keys are stable IDs, never array indexes for dynamic lists. Long lists are virtualized.
- Effects are for synchronizing with external systems only; derive values during render instead of syncing state in effects.
- Forms: one form library across the project (follow the existing one), with schema validation that mirrors the API DTOs.
- Accessibility: semantic HTML first (`button`, `label`, headings in order), visible focus, `alt` on images.
- Only `NEXT_PUBLIC_`/`VITE_` variables reach the browser. Never put a secret behind those prefixes.
- Lazy-load heavy routes and components (`React.lazy`, `next/dynamic`).

## Project-specific

- Next.js 15 App Router. The browser never calls the API directly: it goes through the BFF relay `/api/backend/*`; the API client is `src/shared/lib/api.ts`, built on `openapi-fetch` and the generated `src/shared/lib/api-schema.ts`.
- Session tokens live in HttpOnly cookies set by the Next server. No account token in `localStorage`. CSP uses a nonce set in `src/middleware.ts`: no inline scripts or external resources.
- Code is organised by feature in `src/features/<name>/`; architecture rules are tested in `tests/architecture/`.
