# Security policy (as implemented)

Summary of the measures in place, for the legal adviser and the clubs. The detailed, code-linked description is
`SECURITE-RGPD.md` (French), which stays the source of truth. Operator tasks are listed at the end.

## Access control

- Three roles (administrator, referent, user) enforced by the API on every route; the front never decides.
- Passwords: 12 characters minimum, common passwords refused, random one-time temporary password at creation and reset,
  lockout 15 minutes after 5 failures, rate limits by account, IP and login.
- Sessions: access token 15 minutes, opaque refresh token 30 days sliding with rotation and replay detection, tokens in
  HttpOnly Secure cookies set by the Next.js server, revocation by token version (password change, deactivation, "sign out
  everywhere").
- Idle accounts deactivated after 12 months; administrators reviewed yearly (the daily job counts idle ones).

## Separation between clubs

- One visibility matrix (`features/acces/visibilite.ts`) applied by controllers and by a global interceptor on all responses.
- Injuries belong to the club that entered them. Zone, dates and status only for accounts that manage the player's team (assigned educator, referent, administrator); there is no severity field.
- Under-15 players of other clubs shown as "First name N.", not searchable by name.
- Isolation tests cover every read route for each role of two clubs, plus the PowerPoint export.

## Infrastructure

- HTTPS everywhere, HSTS, CSP with nonce and no external resource, `X-Frame-Options`, `noindex`, no personal data in URLs.
- Row-level security on all tables, no privilege for `anon` and `authenticated`; application database role with minimal
  rights (read and write rows, append-only audit log); migrations run with the owner role.
- Secrets outside the repository, repository guard against personal data files and secrets in CI, dependency audit in CI.
- No external AI service; nothing leaves the hosting.

## Logs, audit and alerts

- Server logs without name, first name or licence (regression test on all log levels).
- Audit log (append-only): logins, account management, medical reads and writes, exports, other clubs' player files, imports,
  rights operations, purges. 12 months. Alerts: mass consultations, serial searches and exports, login bursts.

## Breaches

Procedure and register: `breach-register.md` (72 hours assessment, CNIL notification when risk is likely, information of the
people when risk is high, clubs informed).

## Operator tasks still open (not code)

Regenerate every secret that existed in history or logs; set `ERASURE_HASH_KEY`, `BFF_SECRET`, `JWT_SECRET`; database:
disable the Data API, restrict network access, check encryption at rest and daily backups with a tested restore; create the
mailbox in `LEGAL_CONTACT_RGPD`; fill the `LEGAL_*` identity variables; run the retention purge in simulation first (issue
#114).
