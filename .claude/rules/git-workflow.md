# Git workflow

- Only the lead agent (`chef`) runs git write commands. Other agents never commit, push, switch branches, rebase or stash.
- Branches: `<type>/<issue>-<slug>` from `origin/develop`; hotfixes `hotfix/<issue>-<slug>` from `origin/main`. Lowercase, digits and hyphens.
- Commits: Conventional Commits, English, imperative, lowercase description, no final period, header of 72 characters at most, scope from the project map. One commit per logical unit.
- English only, enforced: the `commit-msg` hook and the PR title check reject non-ASCII characters (accents) and a French first word in the description (`ajoute`, `corrige`, `supprime`, `modifie`, ...). There is no skip variable. A project can extend the word list in `.githooks/commit-denylist`, one word per line.
- PRs: always drafts, against `develop` (hotfixes against `main`). The PR title is the future squash commit message, so it follows the same rules as a commit header.
- Never merge, never mark a PR ready, never push to `main` or `develop`, never force-push. The user does releases.
- Never stage `.env` files, build output, or files the run did not intend to change.
