# shellcheck shell=bash
# Shared config for every factory script. Source it; don't execute it.
# Contract: docs/factory.md → Config. Bash 3.2 compatible (macOS default).
#
# After sourcing:
#   FACTORY_ROOT     top level of the current worktree
#   FACTORY_MAIN     top level of the main checkout (where factory.local lives)
#   FACTORY_STATE    <git-common-dir>/factory: locks, logs, per-call results (outside every worktree)
#   FACTORY_DIR      scripts/factory inside FACTORY_ROOT
#   every FACTORY_* key from docs/factory.md, with defaults applied
#   factory_manifest_fingerprint, factory_install_stamp: the gate's install stamp, shared with the runner

FACTORY_ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || {
  echo "factory: not inside a git repository" >&2
  return 2 2>/dev/null || exit 2
}
_factory_common=$(git -C "$FACTORY_ROOT" rev-parse --path-format=absolute --git-common-dir)
FACTORY_MAIN=$(dirname "$_factory_common")
FACTORY_STATE="$_factory_common/factory"
FACTORY_DIR="$FACTORY_ROOT/scripts/factory"
unset _factory_common

# Committed config from this worktree, then per-machine overrides from the main checkout.
# Values already in the environment win over both (lets tests and one-off runs override).
_factory_env_snapshot=$(env | grep '^FACTORY_' || true)
[ -f "$FACTORY_ROOT/factory.config" ] && . "$FACTORY_ROOT/factory.config"
[ -f "$FACTORY_MAIN/factory.local" ] && . "$FACTORY_MAIN/factory.local"
if [ -n "$_factory_env_snapshot" ]; then
  while IFS= read -r _factory_line; do
    eval "export ${_factory_line%%=*}=\"\${_factory_line#*=}\""
  done <<EOF
$_factory_env_snapshot
EOF
fi
unset _factory_env_snapshot _factory_line

: "${FACTORY_BASE:=main}"
: "${FACTORY_INSTALL_CMD:=}"
: "${FACTORY_BUILD_CMD:=}"
: "${FACTORY_TYPECHECK_CMD:=}"
: "${FACTORY_LINT_CMD:=}"
: "${FACTORY_TEST_CMD:=}"
: "${FACTORY_TEST_FILES_CMD:=$FACTORY_TEST_CMD}"
: "${FACTORY_DEMO_CMD:=}"     # one smoke test of the SPEC.md demo path; run on base after every merge
: "${FACTORY_TEST_PATTERN:=(\.test\.|\.spec\.|_test\.|(^|/)tests?/)}"
: "${FACTORY_DEP_DIRS=node_modules .venv}"   # "=" not ":=": an explicit empty value means none
: "${FACTORY_AGENT_ALLOW:=}"
: "${FACTORY_BUILD_MODEL:=opus}"
: "${FACTORY_REVIEW_MODEL:=opus}"
: "${FACTORY_MAX_FIX_ROUNDS:=2}"
: "${FACTORY_AUTO_MERGE:=1}"
: "${FACTORY_WORKER:=}"
: "${FACTORY_ENTIRE:=auto}"    # auto: use Entire if `entire` is on PATH and the repo is enabled; 0: never
: "${FACTORY_ENTIRE_GRAPH:=auto}"   # agents may run `entire graph`, even with capture off. auto: if capture is on or `entire graph --help` works; 1: always; 0: never
: "${FACTORY_ENTIRE_BRAIN:=0}"   # 1: build agents may ask Entire Brain for a memory brief (opt-in, hour ~8)
: "${FACTORY_EVENT_START:=}"     # ISO-8601 UTC, e.g. 2026-11-28T14:00:00Z: entire.sh enable refuses before it; the judge dry run needs it
: "${FACTORY_ENTIRE_SELFTEST_SECONDS:=300}"
: "${FACTORY_GATE:=$FACTORY_DIR/gate.sh}"   # tests may point this at a fake gate

: "${FACTORY_TESTS_TURNS:=30}"   "${FACTORY_TESTS_MINUTES:=12}"  "${FACTORY_TESTS_USD:=3}"
: "${FACTORY_BUILD_TURNS:=120}"  "${FACTORY_BUILD_MINUTES:=45}"  "${FACTORY_BUILD_USD:=12}"
: "${FACTORY_FIX_TURNS:=60}"     "${FACTORY_FIX_MINUTES:=20}"    "${FACTORY_FIX_USD:=6}"
: "${FACTORY_REVIEW_TURNS:=40}"  "${FACTORY_REVIEW_MINUTES:=15}" "${FACTORY_REVIEW_USD:=6}"

# Windows' native jq.exe writes CRLF, so multi-line `$(… | jq -r …)` values carried "\r" (#79). -b (--binary)
# makes it write LF; it's only switched on where jq actually emits a CR, so macOS and Linux are unchanged.
# The probe prints two lines because Git Bash drops a CR at the very end of a $(…), so only a mid-output CR shows.
if command -v jq >/dev/null 2>&1; then
  case $(printf '[1,2]' | jq -r '.[]' 2>/dev/null) in *$'\r'*) jq() { command jq -b "$@"; } ;; esac
fi

# Paths agents may never change (docs/factory.md → Agent sessions). ERE, matched against repo-relative paths.
FACTORY_PROTECTED='^(\.claude/|\.github/|\.entire/|scripts/factory/|factory\.config$|AGENTS\.md$|docs/factory\.md$|docs/entire\.md$)'

# ---- install stamp: the gate skips an install when a worktree's manifests match its last one (#252) ----------
# Shared so the runner records the install it does in a new sandbox, and the first gate doesn't repeat it (#283).
FACTORY_MANIFEST_RE='(^|/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|requirements[^/]*\.txt|pyproject\.toml|poetry\.lock|uv\.lock|Pipfile(\.lock)?|Cargo\.(toml|lock)|go\.(mod|sum)|Gemfile(\.lock)?|composer\.(json|lock))$'

# factory_manifest_fingerprint <worktree>: every tracked manifest/lockfile, each with its content hash. All of them,
# not only those that differ from the merge-base: a merge from the base can bring a new dependency while leaving
# none different (#252).
factory_manifest_fingerprint() {
  local f
  git -C "$1" -c core.quotePath=false ls-files | grep -E "$FACTORY_MANIFEST_RE" | while IFS= read -r f; do
    if [ -f "$1/$f" ]; then printf '%s %s\n' "$f" "$(git -C "$1" hash-object -- "$f")"; else printf '%s deleted\n' "$f"; fi
  done
}

# factory_install_stamp <worktree>: the file holding the fingerprint of the worktree's last successful install,
# keyed by its top level as the gate's FACTORY_ROOT sees it.
factory_install_stamp() {
  local top
  top=$(git -C "$1" rev-parse --show-toplevel) || return 1
  printf '%s\n' "$FACTORY_STATE/install-stamps/$(printf '%s' "$top" | git hash-object --stdin)"
}

mkdir -p "$FACTORY_STATE/logs" "$FACTORY_STATE/locks" "$FACTORY_STATE/calls" "$FACTORY_STATE/install-stamps"
