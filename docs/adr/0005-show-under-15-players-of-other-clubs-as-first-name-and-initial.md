# 0005. Show under-15 players of other clubs as first name and initial

- Status: accepted
- Date: 2026-12-17
- Related: #102, #90

## Context

A club must prepare matches against clubs whose players it only knows from match sheets. Players under 15 are minors under the digital-consent age, so another club should not get more about them than it needs. Hiding them completely would make match preparation against youth teams impossible; showing full names gives more than needed.

"First name + initial of the surname" reduces exposure but is pseudonymisation, not anonymisation: with the club, team and category around it, a player may stay identifiable. This record settles the display after weighing the options, ahead of the impact assessment (AIPD), which can reopen it.

## Decision

- Another club sees an under-15 player (birth date known, or aligned in a U15 or younger team) as "First name N." (`moins15: true`), nothing else about identity. Not searchable by name, in the advanced player search or in the comparator. Free text, exports (PowerPoint, PDF) apply the same replacement.
- The threshold stays at 15. Under-18s are not given the same protection.
- The display is described as pseudonymisation, with its limits, on the privacy page and in `SECURITE-RGPD.md`. It is never called anonymous.
- Decided by the publisher on 2026-12-17; to be validated by the legal adviser and reviewed in the AIPD (#113).

## Alternatives considered

- **Initials only ("L. M.")**: more discreet, but a player can no longer be matched with a match sheet, which defeats the purpose of match preparation.
- **Shirt number ("Player no. 7")**: nearly anonymous, but the number changes from match to match, so the history of a player becomes unreadable for other clubs.
- **Nothing (hidden)**: maximum protection, but no inter-club scouting on those ages.
- **Same protection under 18**: more protective, but covers many U16-U18 players that recruiters follow; 15 is the digital-consent threshold in France.

## Consequences

- Residual risk accepted and documented: identification stays possible with the club and team around the name. The AIPD must list it and may tighten the display (initials or hidden) without a data model change, since the replacement is centralised in `features/acces/mineurs.ts`.
- Reopen this decision if: the AIPD or the legal adviser asks for it, a complaint concerns a minor, or the age threshold in the law changes.
