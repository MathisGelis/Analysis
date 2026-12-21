# Register of processing activities (draft)

GDPR art. 30. One row per activity. The legal basis has **two columns**: the general basis (art. 6) and, for health data,
the exception that lifts the prohibition (art. 9). Cells `[TO DECIDE]` wait for the legal adviser (issue #112).

**Controller / processor roles**: `[TO DECIDE]` per activity (issue #110). The operator's identity is configured through the
`LEGAL_*` variables (legal notice page). Contact for rights: `LEGAL_CONTACT_RGPD`. DPO: `[TO DECIDE]` (issue #113).

## Activities

| # | Purpose | Data | People | General basis (art. 6) | Health exception (art. 9) | Retention | Recipients | Host |
|---|---|---|---|---|---|---|---|---|
| A1 | Squad management and match preparation by a club | name, first name, position, shirt number, licence, birth date, morphology, match statistics, cards, attendance, staff comments | players of the club (minors included, from youth teams) | `[TO DECIDE]` (legitimate interest of the club is the working assumption) | not applicable | 5 seasons for match sheets, plans, scouting reports; player record anonymised after 5 seasons without match, team or injury | staff accounts of the club only; other clubs see identity, position, match statistics, cards, history (under-15s as "First name N.") | Vercel (front), Render (API), Supabase (database) |
| A2 | Availability follow-up after injury | body zone (list), status, dates, estimated return; **no severity, no free text, no diagnosis** | players of the club | `[TO DECIDE]` | `[TO DECIDE]` (consent or other exception) | end of the season of the injury + 1 year; never an injury still running | accounts that manage the player's team only (educator assigned to the team, referent, administrator) | same |
| A3 | Estimated training and match load ("fatigue") | scores derived from sessions, minutes, injuries, age | players of the club | `[TO DECIDE]` | `[TO DECIDE]` (an estimate that can reveal health: to be qualified) | recomputed; follows the player record | own club only | same |
| A4 | Account management and security | login, name, role, club, password hash, sessions, audit log (technical ids, IP only for login events) | staff users | contract / legitimate interest (security) | not applicable | audit log 12 months; accounts deactivated after 12 months idle, deleted 12 months later; sessions 30 days | administrators of the operator | same |
| A5 | Import of public match sheets and calendars | names, licences, positions, cards, events written on sheets; referees and coaches | players, coaches, referees of all clubs in the competition | `[TO DECIDE]` (see Dossier B for the scouting use) | not applicable | names removed after 5 seasons; coaches and referees kept while the service is used | clubs that have access to the data | same |
| A6 | Handling of rights requests | reference, type, object, deadline, status (no name, no free text); suppression markers (keyed hashes) | requesters, erased people | legal obligation | not applicable | register 3 years after closure; markers 5 years | administrators | same |
| A7 | Live match input by invited people | invitation label (a name or a role), events entered | invited helpers | legitimate interest | not applicable | invitation deleted 30 days after expiry | club staff | same |
| A8 | Lineup, system and score predictions (rule engine; optional trained model) | match-sheet history of a team (starters, shirt numbers, formations, results) | players of the analysed teams | `[TO DECIDE]` | not applicable (no health data enters the model) | model weights kept while used (numeric, no personal data); named lists of training results emptied after 90 days | administrators | same (no external AI service) |

## Recipients and processors (sub-processors of the operator)

| Provider | Role | Location | Guarantees |
|---|---|---|---|
| Vercel | front hosting (Next.js) and relay to the API | region `fra1` (Frankfurt); Vercel Inc. (US), which states that its primary processing facilities are in the United States and that data may be processed anywhere it or its sub-processors operate | DPA effective 2026-03-31, part of the Pro and Enterprise terms (not Hobby: `[TO VERIFY]` plan); EU standard contractual clauses (modules 1 to 3, Irish law) deemed signed with the terms; sub-processor list at its trust centre, notice only if subscribed by e-mail, 5 days to object; breach notice without undue delay; AES-256 at rest, TLS 1.2+, SOC 2 Type 2 report on request. **The DPA prohibits special categories of data (health) in customer data**: injury availability pages and API responses pass through Vercel (server rendering and relay), so this is an open decision tied to issue #112 (see `hosting-providers-health-data.md`). |
| Render | API hosting | Frankfurt; Render Services, Inc. (US), which states that its primary processing operations are in the United States | DPA (version 2024.12.19) accepted with the Terms of Service; ex-EEA transfers under the Data Privacy Framework, otherwise EU standard contractual clauses (module 2, Irish law); sub-processor list and 10 days notice at its trust page; encryption at rest and TLS 1.2+, daily backups, SOC 2 and ISO 27001 stated by the provider |
| Supabase | PostgreSQL database | Ireland; Supabase, Inc. (US); the project database and its backups stay in the chosen region, while metadata, system logs, telemetry and support may be processed elsewhere | DPA (version 2.1) accepted with the Terms of Service; EU standard contractual clauses (module 2, Irish law); sub-processor list with 30 days notice; breach notice within 48 hours; deletion within 30 days after a project deletion (logs up to 365 days); the customer must hold explicit consent for sensitive data (see issues #112 and #106); Data API disabled, network restrictions to set (operator task) |
| Alert webhook (optional) | alerts without personal data | configured by the operator | none unless enabled |

## Not processed

No cookies other than strictly necessary ones, no analytics, no advertising, no external AI service, no e-mail sending, no
payment data.

## Review

Review this register every year (December) and at each new feature that processes a person: add the row first.
