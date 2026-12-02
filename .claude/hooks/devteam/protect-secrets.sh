#!/usr/bin/env bash
# devteam: Claude Code PreToolUse hook (matcher: Bash).
# Blocks shell commands that would print, copy or stage a real .env file.
# .env.example, .env.sample and .env.template stay allowed.
# This is a guardrail, not a security boundary: permissions deny rules cover
# the Read and Edit tools, and sandboxing is the real wall.
# Bash 3.2 compatible (macOS).

set -u

INPUT=$(cat)
CMD=$(printf '%s' "$INPUT" | jq -r '.tool_input.command // empty')
[ -z "$CMD" ] && exit 0

case "$CMD" in
  *.env*) ;;
  *) exit 0 ;;
esac

# Every token that looks like a dotenv file name.
TOKENS=$(printf '%s' "$CMD" | grep -oE '(^|[^A-Za-z0-9_])\.env(\.[A-Za-z0-9_-]+)*' | sed -E 's/^[^.]*//')

SECRET_FOUND=""
for t in $TOKENS; do
  case "$t" in
    .env.example|.env.sample|.env.template|.env.dist) ;;
    *) SECRET_FOUND="$t" ;;
  esac
done
[ -z "$SECRET_FOUND" ] && exit 0

READ_VERBS='(^|[[:space:];|&(])(cat|tac|less|more|head|tail|grep|egrep|fgrep|rg|ag|sed|awk|cut|sort|uniq|strings|xxd|od|hexdump|base64|cp|mv|scp|rsync|source|vim|vi|nvim|nano|emacs|code|bat|jq|yq|tee|curl|wget|wc|diff|nl|fold|column|paste|python|python3|node|ruby|perl|php|openssl|gpg|zip|tar|xargs|printf|echo|env|export|set)([[:space:]]|$)'

if [[ "$CMD" =~ $READ_VERBS ]] \
  || [[ "$CMD" =~ (^|[[:space:];|&])\.[[:space:]]+[^[:space:]]*\.env ]] \
  || [[ "$CMD" =~ \<[[:space:]]*[^[:space:]]*\.env ]] \
  || [[ "$CMD" =~ git[[:space:]]+(add|stash|show|diff|log)[[:space:]] ]]; then
  printf 'devteam secrets policy: this command touches %s. Agents never read, copy or stage .env files. Use .env.example to learn variable names, and ask the user for any value you need.\n' "$SECRET_FOUND" >&2
  exit 2
fi

exit 0
