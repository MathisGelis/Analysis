# 0003. Scope injuries to the teams an account manages

- Status: accepted
- Date: 2026-12-03
- Related: #42, #45, #51

## Context

The security audit of `develop` found that injuries (health data of minors) were scoped to the club only. An educator limited to team A could list, read, create, edit and delete the injuries of every player in the club. Training sessions already use `equipesGerees` for team scoping.

A blessure has no team column. The only link between a player and a team is `joueur.equipesAttachees`, a CSV of team ids. The existing `gereEquipe` rule gives administrators, referents and educators with no assigned team access to every team of the club.

## Decision

- Injuries are scoped by team, computed from `joueur.equipesAttachees` intersected with the teams the account manages (`AccesService.idsJoueursDeMesEquipes`, `joueurDeMesEquipes`). Administrators are not filtered.
- Out-of-scope injuries and players answer 404. A player of another club keeps the existing 403.
- No schema change: no team column on `blessures`, no migration.
- Attaching or detaching a player, and writing team stats, require the player to be in the caller's club and in one of the caller's managed teams or in no team (`AccesService.joueurRattachable`). Attach and detach are audited (`joueur.rattachement_equipe`, `joueur.detachement_equipe`).
- The existing `gereEquipe` model is kept: an account with no assigned team manages every team of the club, so it sees every club injury, as it does for training sessions.

## Alternatives considered

- **Add an `equipeId` column to `blessures`**: more precise history, but needs a migration and a backfill, and an injury would not follow the player between teams.
- **Strictly team-based access for every role, administrators included**: more restrictive, but it would break existing administrator usage and diverges from `entrainements`.
- **Require an explicit team assignment for medical data**: closer to least privilege, but it changes the access model for the whole club. Not decided here.

## Consequences

- A player attached only to teams of a closed or hidden season, or to no team, is invisible to non-administrators. This fails closed.
- A non-administrator can attach a club player who is in no team to a team they manage, and then read that player's injuries. The action is audited. Restricting it, or alerting on it, is a follow-up decision.
- Derived health fields in `joueurs` responses (`scoreFatigue`, `fatigueDetail`, `fatigueEntree`, `blessuresAnt`, `finDerniereBlessure`) follow the same team scope since #51: they are set to null for a player outside the managed teams, and the player stays in the response. The web shows "not available" for a null value and never reads it as 0.
- The club analysis aggregate `fatigueMoy` is returned only when the caller is an administrator, or the analysed team is managed, or every club team in the analysed played matches is managed. It is null otherwise.
- `acwr`, `chargeAcute7j` and `chargeChronic28j` (training load) are not covered: they come from training sessions, already limited by the `entrainements` routes. A follow-up decides whether they follow the same scope.
- A masked player and a player with no recent load both show "not available": the API returns the same null for both.
- Denied accesses (404) are not written to the audit log.
