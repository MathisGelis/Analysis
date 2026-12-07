#!/usr/bin/env bash
# devteam: Claude Code PreToolUse hook on `gh pr create`.
# Runs the project checks before a pull request can be opened.
# Exit 2 blocks the PR and sends the failing output back to Claude.
#
# The hook is registered with an `if` filter in settings.json, but that filter
# can also match compound commands that merely contain another `gh` call, so
# the hook parses tool_input.command itself and does nothing (exit 0) unless a
# command segment (split on ; && || | and newlines) starts with `gh pr create`.
#
# Opt-in: set DEVTEAM_PR_GATE_SKIP_DRAFT=1 in the environment of Claude Code to
# skip the checks when the PR is created with --draft. Off by default.
#
# Bash 3.2 compatible (macOS).

set -u

INPUT=$(cat)
CMD=$(printf '%s' "$INPUT" | jq -r '.tool_input.command // empty')
CWD=$(printf '%s' "$INPUT" | jq -r '.cwd // empty')

# Fast path: not even a candidate.
case "$CMD" in
  *gh*pr*create*) ;;
  *) exit 0 ;;
esac

# Split chained commands on && || ; | and newlines.
PARTS=$(printf '%s\n' "$CMD" | sed -e 's/&&/\
/g' -e 's/||/\
/g' -e 's/;/\
/g' -e 's/|/\
/g')

MATCH=""
while IFS= read -r part; do
  # Trim, then drop leading shell keywords, grouping characters and VAR=value prefixes.
  part=$(printf '%s' "$part" | sed -E \
    -e 's/^[[:space:]]+//' \
    -e 's/^((do|then|else|elif|!|\{|\()[[:space:]]+)+//' \
    -e 's/^(\(|\{)+[[:space:]]*//' \
    -e 's/^([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)+//')
  if [[ "$part" =~ ^gh[[:space:]]+pr[[:space:]]+create([[:space:]]|$) ]]; then
    MATCH="$part"
    break
  fi
done <<EOF
$PARTS
EOF

[ -z "$MATCH" ] && exit 0

if [ "${DEVTEAM_PR_GATE_SKIP_DRAFT:-}" = "1" ] \
  && [[ "$MATCH" =~ (^|[[:space:]])(--draft|-d)([[:space:]=]|$) ]]; then
  exit 0
fi

ROOT="${CLAUDE_PROJECT_DIR:-${CWD:-.}}"
CHECKS="$ROOT/.claude/devteam/checks.sh"

if [ ! -x "$CHECKS" ]; then
  printf 'devteam PR gate: %s is missing or not executable. Run /devteam:doctor.\n' "$CHECKS" >&2
  exit 2
fi

LOG=$(mktemp "${TMPDIR:-/tmp}/devteam-checks.XXXXXX")
if (cd "$ROOT" && "$CHECKS") >"$LOG" 2>&1; then
  rm -f "$LOG"
  exit 0
fi

{
  printf 'devteam PR gate: checks failed, the PR was not opened. Fix the failures (through the responsible dev) and try again.\n'
  printf -- '--- last 60 lines of .claude/devteam/checks.sh ---\n'
  tail -n 60 "$LOG"
} >&2
rm -f "$LOG"
exit 2
