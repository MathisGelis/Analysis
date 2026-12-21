# Data protection impact assessment (AIPD / DPIA): draft

Pre-filled from the code, for the legal adviser and the operator to complete. Format follows the CNIL method (context,
fundamentals, risks, validation). Cells `[TO DECIDE]` and `[TO VERIFY]` are open. **Very likely required before the
processing starts**: the processing combines scoring (computed indicators on people), sensitive data (health), vulnerable
people (minors, down to youth categories) and the crossing of data from several clubs.

## 1. Context

- **Product**: web application for amateur football staffs (squad, match preparation, injury availability, scouting from
  public match sheets). French-speaking users, clubs and leagues in France.
- **Roles**: `[TO DECIDE]` (issue #110). **DPO**: `[TO DECIDE]` (issue #113).
- **Processing activities**: see `register-of-processing.md` (A1 to A8).
- **Data subjects**: players (including minors, with the under-15 rule), coaches, referees, staff users, invited helpers.
- **Hosting**: Vercel (Frankfurt), Render (Frankfurt), Supabase (Ireland). Providers belong to US groups: DPAs and transfer mechanisms reviewed for Render and Supabase (see `register-of-processing.md`); Vercel `[TO VERIFY]`.

## 2. Data flows (from the code)

1. A staff user logs in (session cookies set by the Next.js server, not readable by scripts). The browser only talks to the
   Next.js server, which relays to the API.
2. A staff user imports a match sheet (PDF kept in memory, deleted after parsing). The API stores names, licences, positions,
   cards and events of **all** players on the sheet, whatever their club (indirect collection, see Dossier B).
3. Staff of a club enter their own squad data: injuries (availability only), sessions, plans, comments.
4. The API computes indicators (fatigue estimate, note, discipline, xG, predicted lineup and system, scores of danger and
   chaos, comparator ranks). Each is explained on the page "How scores are computed" and carries a provenance badge.
5. Responses pass through a global visibility filter: another club never receives licence, birth date, morphology,
   health, fatigue, attendance, staff comments or computed evaluations of a player; under-15s appear as "First name N.".
6. A daily job purges data at the end of its retention period (`retention-policy.md`).

## 3. Necessity and proportionality

| Question | Answer from the code | Open |
|---|---|---|
| Purposes specified | sports organisation of the club; analysis of opponents | wording of the inter-club purpose (Dossier B) |
| Legal basis | `[TO DECIDE]` (issues #110, #112) | health exception |
| Minimisation | injuries without free text or diagnosis; no PDF kept; no data in URLs; searches by POST | other free-text fields can still receive health information (issue #117) |
| Accuracy | players can ask for correction; staff can report an error on a player page | |
| Retention | durations with reasons in `retention-policy.md`; daily purge | validation by legal adviser |
| Information of people | public pages "Players and parents", privacy policy, scores page; indirect collection described | delivery to players of other clubs: Dossier B |
| Rights | admin tool for access, export, erasure, objection; register of requests with one-month deadline; suppression list so a re-import does not bring a name back | contact mailbox to create (`LEGAL_CONTACT_RGPD`) |
| Processors | listed in the register | contracts and transfer guarantees `[TO VERIFY]` |
| Transfers outside the EU | none intended; providers are non-EU companies | `[TO VERIFY]` |

## 4. Risks to the people

Scale: severity and likelihood in four levels (negligible, limited, significant, maximal). Existing measures are in
`security-policy.md`. Residual levels are for the operator and the adviser to set.

| Risk | Main sources | Impact on people | Existing measures | Severity | Likelihood | Residual |
|---|---|---|---|---|---|---|
| Illegitimate access to health data or minors' data (another club, an account compromised, an attacker) | other club's staff, attacker, former staff | stigmatisation of a player, misuse of an injury, exposure of a minor | visibility matrix at one place and global interceptor; isolation tests for every route and role; sessions with rotation and replay detection; rate limits and lockout; row-level security on all tables; least-privilege database role; audit log and alerts | `[TO DECIDE]` | `[TO DECIDE]` | `[TO DECIDE]` |
| Unwanted modification (wrong data, wrong score taken as truth) | staff input errors, import errors, model errors | wrongly judged player (selection, recruitment) | no automated decision (human decides, wording of aids), scores explained with method and limits, computed evaluations hidden from other clubs, correction and contestation path with one-month deadline | `[TO DECIDE]` | `[TO DECIDE]` | `[TO DECIDE]` |
| Disappearance of data | outage, deletion, loss of the host | loss of squad history | database backups: operator task (daily, restore tested) | `[TO DECIDE]` | `[TO DECIDE]` | `[TO DECIDE]` |
| Re-identification of pseudonymised minors ("First name N.") | someone who knows the club and the team | a minor recognised | decision recorded in ADR 0005, limited display, no search by name | `[TO DECIDE]` | `[TO DECIDE]` | `[TO DECIDE]` |
| Profiling effects (indicators, predictions) | scoring of people | discrimination, loss of opportunity | position stated (profiling without automated decision), club commitment in the terms of use, scoring policy in Dossier B | `[TO DECIDE]` | `[TO DECIDE]` | `[TO DECIDE]` |
| Keeping data longer than needed | no purge, purge gaps | accumulation of data on minors | daily purge, durations reduced (injuries: season + 1 year), exceptions justified | `[TO DECIDE]` | `[TO DECIDE]` | `[TO DECIDE]` |

## 5. Consultation and validation

| Item | Status |
|---|---|
| Opinion of the DPO | `[TO DECIDE]` |
| Opinion of the data subjects or their representatives (clubs, parents) | `[TO DECIDE]` |
| Need for prior consultation of the CNIL if a high residual risk remains | `[TO DECIDE]` |
| Validation by the controller, date, signatory | `[TO DECIDE]` |

## 6. Action plan

Done in the code: no free-text health data, retention purge and suppression list, rights tool and register, under-15 rule,
computed evaluations hidden from other clubs, transparency pages, security hardening. Open: roles, legal bases, consent
mechanism if chosen (issue #106), health in other free-text fields (issue #117), hosting settings and backups (operator
issue #114), the two scouting modes (issue #99), the shared AI model (issue #93).
