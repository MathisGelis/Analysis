# Final report template

The lead writes the final report **in the user language** from `project.md`, with these sections, in this order. Keep it under one screen. Facts only: every claim must be backed by the diff, a check result, or an agent verdict.

1. **Summary**: what was delivered, in three lines at most, and the PR link.
2. **Files changed**, grouped by layer.
3. **Decisions**: each autonomous decision taken during the run, with its reason in one line. Link the ADR when one was written.
4. **Tests**: tests added, and the result of `.claude/devteam/checks.sh`.
5. **Verification**: one line per verifier (`reviewer-back: OK`, `security: CHANGES REQUESTED → fixed in round 1`, …).
6. **Open points**: the MEDIUM and NIT findings not addressed, and anything left open after two correction rounds.
7. **Discrepancies**: what `pr-reporter` could not confirm, and how it was resolved.
8. **For you to check before merging**: manual checks (screens to look at, migrations to rehearse, settings to change).
