# Demo club

A complete fictional club, Olympique Valdoise, to show the app during a sales meeting. Every club, player and result is invented.

## How it works

- `MODE_DEMO=true` on the API loads `features/demo`. The database is then in memory. If `DATABASE_URL` or `DB_TYPE=postgres` is also set, the API refuses to start, so the demo can never run on a real service.
- At start-up the API builds match sheets, sends them through the normal import, then adds training sessions, availability, live entries and a line-up. It takes about 5 seconds on a laptop, more on a small server.
- Dates follow the current day. The last match day is always last Sunday. Early in the season the match days are closer together, and in summer the demo shows the end of the past season.
- `MODE_DEMO=true` on the web app adds the banner, the meeting guide and the role switch. It asks the API first: on a real API nothing appears.
- Accounts cannot be created or changed in the demo.
- Real match sheets are refused. Only sheets of the invented clubs are accepted. To show a club its own sheet, use the real app.
- Restarting the API resets everything. So does the "Remettre à zéro" button.
- Without `MODE_DEMO`, the module is not loaded and its routes do not exist.

## Accounts

All accounts use the password in `DEMO_MOT_DE_PASSE` (12 characters or more). If it is empty, a random one is written in the start-up logs.

| Login | Role | Teams |
|---|---|---|
| `CLAURENT` | referent | whole club |
| `DFERRER` | educator | Seniors 1 |
| `ACOSTA` | educator | Seniors 2 |
| `SCOLIN` | educator | U17 |

## Run it locally

```bash
# foot-analytics-api
MODE_DEMO=true DEMO_MOT_DE_PASSE=choose-one PORT=4000 npm run start:dev
# foot-analytics-web
MODE_DEMO=true npm run dev
```

## Put it online

The demo needs its own API service and its own web project.

- API: same Docker image, with `MODE_DEMO=true`, `DEMO_MOT_DE_PASSE`, `JWT_SECRET`, `ERASURE_HASH_KEY` and `BFF_SECRET`. No database is needed. Generate new secrets, never copy the ones of the real site.
- Web: same repository, with `MODE_DEMO=true`, `API_URL` pointing to the demo API, and the same `BFF_SECRET`.
