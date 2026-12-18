# Personal data breach register

GDPR article 33(5) requires the controller to document every personal data breach, whether or not it is notified: the
facts, the effects and the remedial action. This file is that register. Add an entry for every breach, including those
judged without risk. Never write names, licence numbers or other personal data of the people concerned here: use counts
and categories.

## Procedure

1. **Detect and contain.** Whoever finds a possible breach (bug, leaked secret, lost device, unexpected access in the
   audit log) tells the operator at once and stops the leak first: revert or hotfix, rotate secrets, revoke sessions
   (`Me déconnecter de tous les appareils`, or bump the token version of the accounts concerned).
2. **Assess within 72 hours** of becoming aware of it: which data, which people, how many, for how long, who could see
   it, and the likely consequences for the people (risk: none, low, high).
3. **Decide and record** in this file:
   - risk unlikely: record only;
   - risk likely: notify the CNIL within 72 hours (online form on cnil.fr), and the clubs whose data is concerned (they
     are the controllers for their squad and health data);
   - high risk (for example health data or minors' data seen by a third party): also inform the people concerned, or
     their legal representatives, in plain language.
4. **Follow up**: link the fix (PR), the tests that now cover it, and any change to the procedure.

## Entry template

| Field | Value |
|---|---|
| Id | YYYY-NN |
| Detected on | date, by whom (role) |
| Period of exposure | from ... to ... |
| Nature | confidentiality / integrity / availability |
| Description | what happened, in two or three sentences |
| Data concerned | categories (identity, stats, health, minors...) |
| People concerned | categories and approximate number |
| Who could see it | categories of recipients |
| Likely consequences | ... |
| Measures taken | fix, rotations, revocations, tests |
| Risk assessment | none / low / high, with the reasons |
| Notification to the CNIL | yes (date, reference) / no (reason) |
| Information of the people | yes (date, how) / no (reason) |
| Decided by | role, date |

## Entries

### 2026-01 — Server reads could reuse another account's token

| Field | Value |
|---|---|
| Id | 2026-01 |
| Detected on | 2026-12-14, during a code review by the development team |
| Period of exposure | from 2026-11-13 (release of #8, server read memoization in `src/shared/lib/api.ts`) to 2026-12-14 (hotfix #72 deployed) |
| Nature | confidentiality |
| Description | The web server memoized its reads to the API with the request headers captured on the first call of the process. A page rendered later by the same server process could therefore read the API with the token of the first account that had used that process, instead of the current user's. The current user could then be shown data that this other account was allowed to read. |
| Data concerned | Whatever the other account could read: squad data, match stats, and, for a staff account of another club, possibly that club's private fields (licence, date of birth, comments, fatigue) and injuries on the pages that display them. Minors may be among the players concerned. |
| People concerned | Players and staff of the clubs using the service during the period. The exact number of pages served with another account's token cannot be reconstructed: the server did not log which token was used. |
| Who could see it | Only authenticated staff accounts of the service (no public or anonymous access). |
| Likely consequences | Disclosure of sports and, possibly, health information to staff of another club using the same service. No disclosure to the public, no modification of data. |
| Measures taken | Hotfix #72: the memoized read takes the URL and the headers as arguments, so a cached response is only reused with the same token; regression test added. Recommended: log out all devices after the deployment. |
| Risk assessment | Judged low by the operator: closed group of authenticated club staff, read-only, short period, early use of the service. |
| Notification to the CNIL | No, decided by the operator on the basis of the assessment above. |
| Information of the people | No (same reason). |
| Decided by | Operator (publisher of the service), 2026-12-17 |
