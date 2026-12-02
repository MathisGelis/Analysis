#!/usr/bin/env bash
# devteam: Claude Code PreToolUse hook (matcher: Bash).
# Enforces the git workflow on commands Claude runs:
#   - branch names: <type>/<issue>-<slug> or hotfix/<issue>-<slug>
#   - no commit on main or develop
#   - no push to main or develop, no force push
#   - no destructive resets or cleans
#   - no PR merge, no "ready for review", PRs are created as drafts
# Exit 2 blocks the command and sends stderr back to Claude.
# Bash 3.2 compatible (macOS).

set -u

INPUT=$(cat)
CMD=$(printf '%s' "$INPUT" | jq -r '.tool_input.command // empty')
CWD=$(printf '%s' "$INPUT" | jq -r '.cwd // empty')
[ -z "$CMD" ] && exit 0

# Fast path: nothing to check.
case "$CMD" in
  *git*|*gh*) ;;
  *) exit 0 ;;
esac

PROTECTED_RE='^(main|develop)$'
BRANCH_RE='^((feat|fix|refactor|perf|test|docs|build|ci|chore|revert)/([0-9]+-)?[a-z0-9]+(-[a-z0-9]+)*|hotfix/([0-9]+-)?[a-z0-9]+(-[a-z0-9]+)*)$'

block() {
  printf 'devteam git policy: %s\n' "$1" >&2
  exit 2
}

current_branch() {
  if [ -n "$CWD" ]; then
    git -C "$CWD" rev-parse --abbrev-ref HEAD 2>/dev/null
  else
    git rev-parse --abbrev-ref HEAD 2>/dev/null
  fi
}

# Split chained commands on && || ; | and newlines, then check each part.
PARTS=$(printf '%s\n' "$CMD" | sed -e 's/&&/\
/g' -e 's/||/\
/g' -e 's/;/\
/g' -e 's/|/\
/g')

check_part() {
  part="$1"
  # Trim leading spaces.
  part=$(printf '%s' "$part" | sed -e 's/^[[:space:]]*//')

  # --- Branch creation --------------------------------------------------
  name=""
  if [[ "$part" =~ ^git[[:space:]]+(checkout|switch)[[:space:]]+-[bBcC][[:space:]]+([^[:space:]]+) ]]; then
    name="${BASH_REMATCH[2]}"
  elif [[ "$part" =~ ^git[[:space:]]+branch[[:space:]]+([^-[:space:]][^[:space:]]*) ]]; then
    name="${BASH_REMATCH[1]}"
  fi
  if [ -n "$name" ]; then
    if ! [[ "$name" =~ $BRANCH_RE ]]; then
      block "branch name '$name' is not allowed. Use <type>/<issue>-<slug> (e.g. feat/42-friend-challenges) or hotfix/<issue>-<slug>, lowercase, digits and hyphens only."
    fi
  fi

  # --- Commit on a protected branch -------------------------------------
  if [[ "$part" =~ ^git[[:space:]]+commit ]]; then
    br=$(current_branch)
    if [[ "$br" =~ $PROTECTED_RE ]]; then
      block "committing on '$br' is not allowed. Create a feature branch from origin/develop first."
    fi
  fi

  # --- Push ---------------------------------------------------------------
  if [[ "$part" =~ ^git[[:space:]]+push ]]; then
    if [[ "$part" =~ (^|[[:space:]])(-f|--force|--force-with-lease|--force-if-includes)([[:space:]=]|$) ]] || [[ "$part" =~ [[:space:]]\+[^[:space:]]+ ]]; then
      block "force push is not allowed."
    fi
    if [[ "$part" =~ (^|[[:space:]:/])(main|develop)([[:space:]]|$) ]]; then
      block "pushing to main or develop is not allowed. Push your feature branch and open a draft PR."
    fi
    if [[ "$part" =~ ^git[[:space:]]+push[[:space:]]*$ ]] || [[ "$part" =~ ^git[[:space:]]+push[[:space:]]+(-u[[:space:]]+)?origin[[:space:]]*$ ]]; then
      br=$(current_branch)
      if [[ "$br" =~ $PROTECTED_RE ]]; then
        block "pushing '$br' is not allowed."
      fi
    fi
  fi

  # --- Destructive commands ---------------------------------------------
  if [[ "$part" =~ ^git[[:space:]]+reset[[:space:]].*--hard ]]; then
    block "git reset --hard is not allowed. Ask the user."
  fi
  if [[ "$part" =~ ^git[[:space:]]+clean([[:space:]]|$) ]]; then
    block "git clean is not allowed. Ask the user."
  fi

  # --- Pull requests ------------------------------------------------------
  if [[ "$part" =~ ^gh[[:space:]]+pr[[:space:]]+merge ]]; then
    block "merging is done by the user, never by an agent."
  fi
  if [[ "$part" =~ ^gh[[:space:]]+pr[[:space:]]+ready ]]; then
    block "marking a PR ready for review is done by the user."
  fi
  if [[ "$part" =~ ^gh[[:space:]]+pr[[:space:]]+create ]]; then
    if ! [[ "$part" =~ (^|[[:space:]])(--draft|-d)([[:space:]]|$) ]]; then
      block "PRs must be opened as drafts: add --draft."
    fi
    if [[ "$part" =~ --base[[:space:]=]+main([[:space:]]|$) ]]; then
      br=$(current_branch)
      case "$br" in
        hotfix/*) ;;
        *) block "only hotfix branches target main. Use --base develop." ;;
      esac
    fi
  fi
  return 0
}

while IFS= read -r p; do
  [ -z "$p" ] && continue
  check_part "$p"
done <<EOF
$PARTS
EOF

exit 0
