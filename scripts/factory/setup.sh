#!/bin/bash
# One-time, idempotent factory setup: preflight (with fix-it messages), labels with colours, the Factory ledger issue.
# Safe to re-run. Exit: 0 ready · 1 something needs fixing (each problem printed with how to fix it)
set -o pipefail
. "$(dirname "$0")/config.sh" || exit 2
. "$(dirname "$0")/lib.sh" || exit 2
trap 'rm -rf "$FACTORY_TMP"' EXIT
FAIL=0 GH_OK=0
ok() { echo "  ok    $1"; }
bad() { echo "  FIX   $1"; echo "        → $2"; FAIL=1; }
warn() { echo "  warn  $1"; echo "        → $2"; }

echo "Preflight"
for t in git jq perl gh; do command -v "$t" >/dev/null 2>&1 && ok "$t installed" || bad "$t is not installed" "install it (macOS: brew install $t)"; done
v=$(git --version 2>/dev/null | sed -n 's/^git version \([0-9][0-9]*\)\.\([0-9][0-9]*\).*/\1 \2/p')
set -- $v
if [ -n "$v" ] && { [ "$1" -gt 2 ] || { [ "$1" = 2 ] && [ "$2" -ge 31 ]; }; }; then ok "git $1.$2"; else bad "git ≥ 2.31 needed (config.sh uses rev-parse --path-format)" "upgrade git (macOS: brew install git)"; fi
command -v claude >/dev/null 2>&1 && claude --version >/dev/null 2>&1 && ok "claude $(claude --version 2>/dev/null | head -n 1)" ||
  bad "claude (Claude Code CLI) not found" "install Claude Code and run \`claude\` once to log in"
if gh auth status >/dev/null 2>&1; then
  GH_OK=1; ok "gh authenticated"
  perm=$(gh repo view --json nameWithOwner,viewerPermission 2>/dev/null | jq -r '"\(.nameWithOwner) \(.viewerPermission)"')
  case ${perm##* } in
    ADMIN | MAINTAIN | WRITE) ok "repo ${perm% *} (${perm##* })" ;;
    *) bad "no write access to this repo (${perm:-unknown})" "ask the repo owner to add you as a collaborator with write access"; GH_OK=0 ;;
  esac
  gh variable list >/dev/null 2>&1 && ok "repo variables readable (FACTORY_MODE: $(factory_mode))" ||
    bad "can't read repo variables (FACTORY_MODE)" "refresh gh scopes: gh auth refresh -s repo; reading Actions variables needs collaborator access"
else
  bad "gh is not authenticated" "run: gh auth login"
fi
[ -n "$FACTORY_TEST_CMD" ] && ok "FACTORY_TEST_CMD=$FACTORY_TEST_CMD" ||
  bad "FACTORY_TEST_CMD is empty" "set the stack's commands in factory.config (FACTORY_TEST_CMD, FACTORY_BUILD_CMD, FACTORY_LINT_CMD, …)"
[ -n "$FACTORY_LINT_CMD$FACTORY_TYPECHECK_CMD" ] && ok "lint/typecheck command set" ||
  warn "FACTORY_LINT_CMD and FACTORY_TYPECHECK_CMD are both empty" "workers will build and review but not merge until one is set in factory.config"
factory_check_allow 2>"$FACTORY_TMP/allow.err" && ok "FACTORY_AGENT_ALLOW is safe" ||
  bad "$(head -n 1 "$FACTORY_TMP/allow.err")" "edit FACTORY_AGENT_ALLOW in factory.config"
[ -n "$(git config user.email)" ] && ok "git identity set" ||
  bad "no git identity for commits" "set user.name and user.email in this repo (git config user.email …) or globally; the factory never sets one"
if [ "${FACTORY_ENTIRE:-auto}" != 0 ]; then
  if [ -x "$FACTORY_DIR/entire.sh" ] && "$FACTORY_DIR/entire.sh" preflight >"$FACTORY_TMP/entire.out" 2>&1; then ok "Entire ready"
  elif [ "$FACTORY_ENTIRE" = 1 ]; then bad "Entire preflight failed" "$(head -n 3 "$FACTORY_TMP/entire.out")"
  else warn "Entire not in use" "$(head -n 3 "$FACTORY_TMP/entire.out" 2>/dev/null)"; fi
fi
git config gc.auto 0 && ok "git gc.auto 0 (worktrees and checkpoint refs stay intact)"
[ -x "$FACTORY_GATE" ] && ok "gate: $FACTORY_GATE" || bad "gate not executable: $FACTORY_GATE" "restore scripts/factory/gate.sh (chmod +x)"

if [ "$GH_OK" = 1 ]; then
  echo "Labels"
  while IFS='|' read -r name color desc; do
    gh label create "$name" --color "$color" --description "$desc" --force >/dev/null 2>&1 && ok "$name" || bad "label $name" "check gh access: gh label list"
  done <<'EOF'
ready|0E8A16|Agent may take it (humans only)
in-progress|FBCA04|Claimed by a worker or a human
in-review|1D76DB|PR open, review loop running
needs-human|D93F0B|Stuck; the latest factory comment says why
agent-proposal|C5DEF5|Follow-up an agent suggested; triage to ready or close
rule-proposal|BFD4F2|A mistake seen in 2 PRs; proposes a check
P0|B60205|On the demo path
P1|D93F0B|Important
P2|FBCA04|Nice to have
no-tests|EDEDED|Nothing automatable; skips the tests-first call and red proof
demo-broken|B60205|Post-merge demo check failed on base; stop the line
EOF
  echo "Ledger"
  l=$(factory_ledger_issue)
  if [ -n "$l" ]; then ok "Factory ledger is #$l"
  else
    l=$(factory_issue_create "Factory ledger" "Machine-written by the factory: one comment per complete review, \`<!-- factory:ledger pr=<n> patterns=slug-a,slug-b -->\`. A pattern seen on 2 different PRs opens one \`rule-proposal\` issue for a check (docs/factory.md → Seen twice). Keep this issue open; don't edit the comments.") &&
      ok "created Factory ledger #$l" || bad "could not create the Factory ledger issue" "check gh access: gh issue create"
  fi
fi
echo
[ "$FAIL" = 0 ] && echo "SETUP OK: start a worker with scripts/factory/run.sh (try --dry-run first)" || echo "SETUP INCOMPLETE: fix the items marked FIX and re-run"
exit "$FAIL"
