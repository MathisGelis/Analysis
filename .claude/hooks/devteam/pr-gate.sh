#!/usr/bin/env bash
# devteam: Claude Code PreToolUse hook on `gh pr create`.
# Runs the project checks before a pull request can be opened.
# Exit 2 blocks the PR and sends the failing output back to Claude.
# Bash 3.2 compatible (macOS).

set -u

INPUT=$(cat)
CWD=$(printf '%s' "$INPUT" | jq -r '.cwd // empty')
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
