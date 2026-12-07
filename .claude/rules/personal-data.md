---
paths:
  - "foot-analytics-fullstack/foot-analytics-api/src/features/joueurs/**"
  - "foot-analytics-fullstack/foot-analytics-api/src/features/sante/**"
  - "foot-analytics-fullstack/foot-analytics-api/src/features/blessures/**"
  - "foot-analytics-fullstack/foot-analytics-api/src/features/utilisateurs/**"
  - "foot-analytics-fullstack/foot-analytics-api/src/features/auth/**"
  - "foot-analytics-fullstack/foot-analytics-api/src/features/acces/**"
  - "foot-analytics-fullstack/foot-analytics-api/src/features/audit/**"
  - "foot-analytics-fullstack/foot-analytics-api/src/features/fmi/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/features/joueurs/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/features/fmi/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/features/comptes/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/features/auth/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/features/audit/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/app/joueur/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/app/medical/**"
  - "foot-analytics-fullstack/foot-analytics-web/src/app/effectif/**"
---

# Personal data (GDPR)

This project processes personal data. Rules for any code that collects, stores, displays, logs or exports it:

- Collect and return only the fields the feature needs. No `SELECT *` into API responses; map entities to response DTOs.
- Never write personal data (names, emails, licence numbers, dates of birth, phone numbers, IPs) to logs, error messages, analytics events or URLs. Log stable technical IDs instead.
- Data about minors requires a documented legal basis and, where applicable, parental consent. Any new field about minors is flagged to the `security` agent.
- Every new personal-data field has a deletion path (account deletion, retention job) or the gap is recorded in the PR report.
- Data is always scoped to its owner (user, club, team, tenant) on the server side. Never trust an ID from the client without an ownership check.
- Test fixtures and seeds use generated data, never real people.

## Project-specific

- Players are mostly minors (youth football). Age threshold: 15 (French digital-consent age).
- Personal data lives in `joueurs`, `sante`, `blessures`, `utilisateurs`, `fmi` imports and the `journal_audit` table. See `SECURITE-RGPD.md` for the existing technical measures.
- Medical reads and writes, exports and imports are recorded in the append-only audit log: keep that when adding routes.
