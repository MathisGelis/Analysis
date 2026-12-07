# 0004. Keep the FMI import list in an app-wide client store

- Status: accepted
- Date: 2026-12-07
- Related: feat/fmi-import-list-persistence

## Context

The FMI import list lived in `useState` of `ImportPage`, so navigating away unmounted the page and lost the list. The API has no endpoint listing past imports, and each PDF is sent in its own request driven by the browser (to avoid the 2-minute proxy timeout).

## Decision

Uploads and the list are owned by a framework-free store (`features/fmi/lib/import-store.ts`) exposed through a provider mounted in `app/layout.tsx`. Finished entries are kept 10 minutes after their own completion and mirrored in `sessionStorage` (display metadata only, bound to the owner user id). In-progress uploads are not persisted. The list is cleared on logout and on user change.

## Alternatives considered

- **Server-side import history**: survives reloads and devices, but needs a table, a migration, an endpoint and a personal-data review. Disproportionate for a 10-minute view.
- **In-memory provider only**: simpler, but a reload would empty the list.

## Consequences

- No API or contract change.
- An import still running is lost if the tab is closed or reloaded.
- Browser storage now holds import metadata (file names, match ids, error text) for up to 10 minutes: `SECURITE-RGPD.md` should mention it.
