# Dossier B: inter-club scouting (draft)

Separate from Dossier A. It covers the use of data about **players of other clubs** drawn from public match sheets, shown to
a club to prepare a match or to look for players. **Do not sell or open this mode to customers before this dossier is
validated** (see issue #99 for the two modes: internal use versus inter-club scouting; the decision is pending, this text
describes the current behaviour).

## 1. Register (separate)

| Item | Value |
|---|---|
| Activity | analysis of competition data about players, coaches and referees of all clubs, for opponent preparation and player search |
| Controller | the operator, for this activity (it decides purposes and means): `[TO DECIDE]` (issue #110) |
| People | players (minors included), coaches, referees named on sheets of the competitions imported |
| Data | name, first name, licence, position, shirt number, starter or substitute, minutes, goals, cards, events, club, team, season; coaches and referees: name, licence, function |
| Source | public match sheets (FMI) imported by staff users; public team calendar (no data on people) |
| Not collected | birth date, health, morphology, comments about a player of another club (they only exist for the player's own club) |
| Recipients | staff accounts of customer clubs, under the visibility rules of section 5 |
| Retention | names removed after 5 seasons (scores stay); scouting reports 5 seasons |
| Indirect collection | yes: people on a sheet did not give their data to the operator |
| Hosting | see `register-of-processing.md` |

## 2. Legal basis and balancing test (draft)

- **Working basis**: legitimate interest (art. 6(1)(f)) of customer clubs and of the operator in preparing matches and
  finding players, on data already made public by the competition. `[TO DECIDE]` with the adviser.
- **Necessity**: opponent preparation needs the lineups, cards and results already visible to all clubs of the league; a
  player search needs position, minutes played and presence on sheets.
- **Balancing**:

| Factor | Assessment |
|---|---|
| Expectation of the people | sheets are signed by both teams and read by the opponent, the referee and the league; a club analysing them is expected; a cross-club indicator and a cross-season search are less expected `[TO DECIDE]` |
| Nature of the data | sports facts only; no health, no birth date, no contact |
| People concerned | many minors: reinforced by the under-15 display rule (ADR 0005) and exclusion from name search, advanced search and comparator |
| Impact | possible profiling (comparator ranks, probabilities); mitigated by hiding all computed evaluations of a player from other clubs, no automated decision |
| Safeguards | visibility matrix, audit log with alerts on mass consultation, no export of other clubs' private data, right to object handled as an erasure, suppression list against re-import |
| Result | `[TO DECIDE]` |

## 3. Information of the players (indirect collection, art. 14)

- Public page "Players and parents" (what is stored, who sees what, under-15s, retention, how to act), linked from the
  footer and the privacy policy; the page about computed scores.
- Individual information at first contact is not planned (disproportionate effort is the usual exception: `[TO DECIDE]`
  with the adviser, who may ask for an announcement to clubs or leagues instead).
- Contact for rights: `LEGAL_CONTACT_RGPD`; answer within one month by a person.

## 4. Scoring policy

What the application computes about a person, who sees it, and its status.

| Indicator | Computed about | Visible to other clubs? | Status |
|---|---|---|---|
| Match statistics, cards, history | the player | yes (facts from sheets); under-15s as "First name N." | fact |
| Indicative note, discipline profile and index, load estimate | the player | **no**, for all players | estimate |
| Comparator rank among players of the same position (at least 270 minutes) | the player | yes, as a league comparison; under-15s excluded | estimate |
| Key players (positive impact on team points) | the player, in a team report | yes (positive only) | estimate |
| Negative impact on team points ("players associated with fewer points") | the player | **no** | estimate |
| Predicted lineup, system, score; danger and chaos scores | the team | yes | estimate |

Rules: every estimate carries a provenance badge, an info button (method, limits) and the page "How scores are computed";
no feature selects, excludes, ranks or sanctions a person on its own; the terms of use bind clubs not to base an important
decision on an estimate alone nor to use it in a discriminatory way. Open: the status of key players and of the comparator
for other clubs' players is tied to the decision on the two modes (issue #99).

## 5. Contestation procedure

Any person can ask, through `LEGAL_CONTACT_RGPD`, to see, correct, erase, limit, object to or contest a computed figure. The
operator records the request with a reference and a one-month deadline (extendable by two months if complex, the person being
told within the month), a human re-examines it, answers, and closes it in the register. Objection is handled like an
erasure: the person is erased from all sheets of the operator's base and a suppression marker prevents the name from
coming back with a new import. Staff can also report an error on a player page.

## 6. Analysis of the FFF sources (reuse rights)

| Source | What it gives | How it is obtained | Reuse question | Status |
|---|---|---|---|---|
| Match sheets (FMI) | lineups, cards, events, referees, coaches, names and licences | PDFs downloaded by staff users from their own access, imported by them; PDF not kept | terms of use of the FMI and of the federation; whether a club may import sheets of other clubs and share the result with other clubs; database rights | `[TO VERIFY]` with the federation / adviser |
| Team calendar (`media.fff.fr`, `.ics`) | dates, venues, clubs, rounds (no data on people) | public file downloaded by the server from a strictly checked address | published for download; reuse for organisation | `[TO VERIFY]` (low risk) |
| Competition standings and results | scores, ranking | computed from the sheets | public results | `[TO VERIFY]` |

Questions for the federation and the adviser: is a licence number a usable identifier outside the sheet; are staff
accounts allowed to import sheets of matches in which their club did not play; is a commercial service built on these
sheets compatible with the FMI terms; are the sheets "open data" in the sense of the law on public data reuse.
Until answered, the operator should not claim in contracts that the data are freely reusable.

## 7. Before opening the mode to customers

Validate this dossier; settle roles (#110) and legal bases (#112); answer the source questions above; take the decision on
the two modes (#99); check the information and contestation channels work (mailbox, register); run the impact assessment
(`dpia-draft.md`, #113).
