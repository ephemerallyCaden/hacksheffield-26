#!/usr/bin/env bash
# The gate: the only place tests run, and the only definition of done. Contract: docs/factory.md → The gate.
#
#   scripts/factory/gate.sh [--issue N] [--ci] [--no-red]
#   scripts/factory/gate.sh --demo [--ref <ref>]
#
# install → build → typecheck → lint → red proof (fails at test(#N), passes at HEAD) → full suite → hygiene,
# stopping at the first failure.
# stdout: one line per step (`PASS|FAIL|SKIP <step> <secs>s`), the tail of a failing step's output, and a final
# `GATE PASS|FAIL <step> <secs>s`. Full output goes to <git-common-dir>/factory/logs/issue-<N>/gate.log.
# Exit: 0 green · 1 a check failed · 2 config/usage error · 3 red proof failed · 4 no tests-first commit.
#
#   --issue N   issue number (default: from an agent/<N>-… or human/<N>-… branch; with --ci, from GITHUB_HEAD_REF)
#   --ci        fresh checkout: always install
#   --no-red    skip the red proof
#   --demo      instead: run FACTORY_DEMO_CMD (DEMO_MODE=fixtures) in a temporary worktree at --ref (default HEAD)
#   FACTORY_NO_TESTS=1  the issue is labelled no-tests: skip the red proof, allow an empty FACTORY_TEST_CMD
#   FACTORY_AGENT=1     changes to protected paths fail hygiene (set by the runner for agent work)
#
# Bash 3.2 compatible (macOS /bin/bash); BSD and GNU userland; needs git and perl.
set -u
set -m   # job control: every step runs in its own process group, so it can be killed whole (servers, workers)

GATE_HOME=$(cd "$(dirname "$0")" && pwd)
TAIL_LINES=60

usage() { echo "usage: gate.sh [--issue N] [--ci] [--no-red] | gate.sh --demo [--ref <ref>]" >&2; }
bail_usage() { echo "gate: $1" >&2; usage; echo "GATE FAIL usage 0s"; exit 2; }

ISSUE= CI_MODE= NO_RED= DEMO= REF=
while [ $# -gt 0 ]; do
  case $1 in
    --issue) [ $# -ge 2 ] || bail_usage "--issue needs a number"; ISSUE=$2; shift 2 ;;
    --issue=*) ISSUE=${1#--issue=}; shift ;;
    --ci) CI_MODE=1; shift ;;
    --no-red) NO_RED=1; shift ;;
    --demo) DEMO=1; shift ;;
    --ref) [ $# -ge 2 ] || bail_usage "--ref needs a commit"; REF=$2; shift 2 ;;
    --ref=*) REF=${1#--ref=}; shift ;;
    -h | --help) usage; exit 0 ;;
    *) bail_usage "unknown argument: $1" ;;
  esac
done
case $ISSUE in *[!0-9]*) bail_usage "--issue needs a number, got '$ISSUE'" ;; esac
[ -z "$REF" ] || [ -n "$DEMO" ] || bail_usage "--ref only goes with --demo"

. "$GATE_HOME/config.sh" || { echo "GATE FAIL config 0s"; exit 2; }
cd "$FACTORY_ROOT" || exit 2
NO_TESTS=${FACTORY_NO_TESTS:-}

if [ -z "$ISSUE" ] && [ -z "$DEMO" ]; then
  branch=
  [ -n "$CI_MODE" ] && branch=${GITHUB_HEAD_REF:-}
  [ -n "$branch" ] || branch=$(git symbolic-ref --quiet --short HEAD 2>/dev/null)
  ISSUE=$(printf '%s\n' "$branch" | sed -n -E 's#^(agent|human)/([0-9]+)(-.*)?$#\2#p')
fi

LOG_DIR="$FACTORY_STATE/logs/issue-${ISSUE:-none}"
[ -n "$DEMO" ] && LOG_DIR="$FACTORY_STATE/logs/demo"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/gate.log"
# What stdout shows: paths relative to the repo, never absolute ones (the runner posts gate tails to PRs).
case $LOG in
  "$FACTORY_MAIN"/*) LOG_SHOWN=${LOG#"$FACTORY_MAIN"/} ;;
  "$HOME"/*) LOG_SHOWN="~${LOG#"$HOME"}" ;;
  *) LOG_SHOWN=$LOG ;;
esac

# ---- output ------------------------------------------------------------------------------------------------
CURRENT_STEP=start STEP_T0=0
log() { printf '%s\n' "$*" >>"$LOG"; }
say() { printf '%s\n' "$*"; log "$*"; }
finish() { say "GATE $2 $3 ${SECONDS}s"; exit "$1"; }   # finish <exit code> <PASS|FAIL> <step>
begin_step() { CURRENT_STEP=$1; STEP_T0=$SECONDS; log "--- $1${2:+: $2}"; }
step_line() { say "$1 $CURRENT_STEP $((SECONDS - STEP_T0))s${2:+ ($2)}"; }   # step_line <PASS|FAIL|SKIP> [note]
show_tail() {   # show_tail <file>: the end of a failing step's output, on stdout only (it's already in the log)
  echo "----- $CURRENT_STEP output (last $TAIL_LINES lines; full log: $LOG_SHOWN)"
  tail -n "$TAIL_LINES" "$1" | relpaths
  echo "-----"
}
relpaths() {   # strip the temp worktree, this worktree and the main checkout from paths; $HOME becomes ~
  GATE_PATHS="$LAST_WT_REAL
$LAST_WT
$FACTORY_ROOT
$FACTORY_MAIN" perl -pe '
    BEGIN { @p = grep { length } split /\n/, $ENV{GATE_PATHS}; $h = $ENV{HOME} // "" }
    for my $p (@p) { s/\Q$p\E\///g; s/\Q$p\E(?![\w.-])/./g }
    s/\Q$h\E(?=\/|$)/~/g if length $h > 1;
  '
}
config_error() {   # config_error <message> [check, default config]
  log "=== $(date -u +%Y-%m-%dT%H:%M:%SZ) gate issue=${ISSUE:-none} pid=$$: config error"
  say "gate: $1"
  finish 2 FAIL "${2:-config}"
}

# ---- processes, signals, cleanup ---------------------------------------------------------------------------
CHILD= TMP_WT= WORK= LOCK_MKDIR= LAST_WT= LAST_WT_REAL=

kill_child() {   # TERM the running step's whole process group, then KILL whatever ignored it
  [ -n "$CHILD" ] || return 0
  kill -TERM -- "-$CHILD" 2>/dev/null
  local n=20
  while [ "$n" -gt 0 ] && kill -0 -- "-$CHILD" 2>/dev/null; do sleep 0.1; n=$((n - 1)); done
  kill -KILL -- "-$CHILD" 2>/dev/null
  wait "$CHILD" 2>/dev/null
  CHILD=
}

# run_cmd <dir> <output file> <command> [args…]: `bash -c <command>` in <dir> as its own process group, stdin from
# /dev/null, without the lock fd. Whatever the step leaves running (a dev server) is killed when it returns.
run_cmd() {
  local dir=$1 out=$2 cmd=$3 rc
  shift 3
  (cd "$dir" && exec bash -c "$cmd" gate-step "$@" 9>&-) </dev/null >"$out" 2>&1 &
  CHILD=$!
  wait "$CHILD"
  rc=$?
  kill -TERM -- "-$CHILD" 2>/dev/null
  CHILD=
  return "$rc"
}

remove_worktree() {
  [ -n "$TMP_WT" ] || return 0
  local d
  for d in $FACTORY_DEP_DIRS; do [ -L "$TMP_WT/wt/$d" ] && rm -f "$TMP_WT/wt/$d"; done   # never follow into real deps
  git worktree remove --force "$TMP_WT/wt" >/dev/null 2>&1
  rm -rf "$TMP_WT"
  git worktree prune >/dev/null 2>&1
  TMP_WT=
}

# Red-proof and demo worktrees of gates that died without cleaning up (SIGKILL, power loss).
prune_stale_worktrees() {
  local p pid
  git worktree list --porcelain | sed -n 's/^worktree //p' | while IFS= read -r p; do
    case $p in */factory-redproof-* | */factory-demo-*) ;; *) continue ;; esac
    pid=${p##*/factory-}
    pid=${pid#*-}
    pid=${pid%%.*}
    case $pid in '' | *[!0-9]*) continue ;; esac
    kill -0 "$pid" 2>/dev/null && continue
    git worktree remove --force "$p" >/dev/null 2>&1
    rm -rf "${p%/wt}"
  done
  git worktree prune >/dev/null 2>&1
}

release_lock() {
  if [ -n "$LOCK_MKDIR" ] && [ "$(cat "$LOCK_MKDIR/pid" 2>/dev/null)" = "$$" ]; then rm -rf "$LOCK_MKDIR"; fi
  LOCK_MKDIR=
}

cleanup() {
  kill_child
  remove_worktree
  release_lock
  [ -n "$WORK" ] && rm -rf "$WORK"
}

on_signal() {   # on_signal <exit code> <signal>
  trap '' INT TERM HUP
  kill_child
  step_line FAIL "interrupted by SIG$2"
  finish "$1" FAIL "$CURRENT_STEP"
}

trap cleanup EXIT
trap 'on_signal 130 INT' INT
trap 'on_signal 143 TERM' TERM
trap 'on_signal 129 HUP' HUP

# ---- lock: one gate at a time per clone (all worktrees share the git common dir) ----------------------------
LOCK_FILE="$FACTORY_STATE/locks/gate.lock"

fd_lock() {   # fd_lock <flock|perl> [-n]: flock(2) fd 9. The lock lives on the open file, so it lasts until we exit.
  if [ "$1" = flock ]; then
    flock ${2:+"$2"} 9
  else
    perl -MFcntl=:flock -e 'open(my $fh, ">>&=", 9) or exit 2; exit(flock($fh, $ARGV[0] ? LOCK_EX | LOCK_NB : LOCK_EX) ? 0 : 1)' "${2:+1}"
  fi
}

lock_holder() { cat "$1" 2>/dev/null || echo unknown; }

acquire_lock() {
  local tool=${FACTORY_LOCK_TOOL:-auto} rc holder waited= empty=0
  if [ "$tool" = auto ]; then
    if command -v flock >/dev/null 2>&1; then tool=flock
    elif command -v perl >/dev/null 2>&1; then tool=perl   # macOS: lockf(1) can only wrap a command
    else tool=mkdir; fi
  fi
  CURRENT_STEP=lock
  STEP_T0=$SECONDS
  if [ "$tool" != mkdir ]; then
    exec 9>>"$LOCK_FILE" || return 1
    if ! fd_lock "$tool" -n; then
      say "waiting for gate lock held by $(lock_holder "$LOCK_FILE.pid")"
      fd_lock "$tool" &   # in the background so a signal interrupts the wait
      CHILD=$!
      wait "$CHILD"
      rc=$?
      CHILD=
      [ "$rc" -eq 0 ] || return 1
    fi
    printf '%s\n' "$$" >"$LOCK_FILE.pid"
    return 0
  fi
  # mkdir fallback: atomic create; a lock whose owner is dead (or never wrote its pid) is taken over.
  local d="$LOCK_FILE.d"
  while ! mkdir "$d" 2>/dev/null; do
    holder=$(cat "$d/pid" 2>/dev/null)
    if [ -z "$holder" ]; then
      empty=$((empty + 1))
      if [ "$empty" -ge 50 ]; then rm -rf "$d"; empty=0; fi
    elif ! kill -0 "$holder" 2>/dev/null; then
      log "gate: taking over the lock left by dead process $holder"
      mv "$d" "$d.stale.$$" 2>/dev/null && rm -rf "$d.stale.$$"
      continue
    elif [ -z "$waited" ]; then
      say "waiting for gate lock held by $holder"
      waited=1
    fi
    sleep 0.1
  done
  printf '%s\n' "$$" >"$d/pid"
  LOCK_MKDIR=$d
}

# ---- config checks (before waiting for the lock) ------------------------------------------------------------
BASE_REF=
for ref in "refs/remotes/origin/$FACTORY_BASE" "refs/heads/$FACTORY_BASE"; do
  if git rev-parse --verify -q "$ref^{commit}" >/dev/null; then BASE_REF=$ref; break; fi
done
if [ -n "$DEMO" ]; then
  [ -n "$REF" ] || [ -n "$BASE_REF" ] || config_error "--demo: no --ref, and neither origin/$FACTORY_BASE nor $FACTORY_BASE exists"
  REF=${REF:-$BASE_REF}
  DEMO_SHA=$(git rev-parse --verify -q "$REF^{commit}") || config_error "--ref: no such commit: $REF"
  RUN_INFO="demo ref=${REF#refs/*/}@$(git rev-parse --short "$DEMO_SHA")"
else
  if [ -z "$FACTORY_TEST_CMD" ] && [ "$NO_TESTS" != 1 ]; then
    config_error "FACTORY_TEST_CMD is empty. Fill in the stack commands in factory.config (kickoff), or set FACTORY_NO_TESTS=1 for a no-tests issue." unconfigured
  fi
  [ -n "$BASE_REF" ] || config_error "can't find the base branch: neither origin/$FACTORY_BASE nor $FACTORY_BASE exists (git fetch origin, or set FACTORY_BASE)"
  BASE_NAME=${BASE_REF#refs/*/}
  MB=$(git merge-base HEAD "$BASE_REF" 2>/dev/null) || config_error "HEAD has no merge-base with $BASE_NAME"
  RUN_INFO="issue=${ISSUE:-none} base=$BASE_NAME@$(git rev-parse --short "$MB") ci=${CI_MODE:-0} no_red=${NO_RED:-0} no_tests=${NO_TESTS:-0} agent=${FACTORY_AGENT:-0}"
fi

TMP_ROOT=${TMPDIR:-/tmp}
TMP_ROOT=${TMP_ROOT%/}
WORK=$(mktemp -d "$TMP_ROOT/factory-gate.XXXXXX") || config_error "can't create a temp dir in $TMP_ROOT"

# ---- steps --------------------------------------------------------------------------------------------------

# run_logged <label> <dir> <command> [args…]: run_cmd, append its output and exit code to the log.
# Sets RC and OUT_FILE.
run_logged() {
  local label=$1 dir=$2
  shift 2
  OUT_FILE="$WORK/$label.out"
  run_cmd "$dir" "$OUT_FILE" "$@"
  RC=$?
  cat "$OUT_FILE" >>"$LOG"
  log "--- $label exit $RC"
}

# fail_step <exit code> <note> [output file] [message line…]: the FAIL line, the output's tail, any messages, and
# the summary. Exits.
fail_step() {
  local code=$1 note=$2 out=${3:-}
  shift 2
  [ $# -gt 0 ] && shift
  step_line FAIL "$note"
  [ -n "$out" ] && show_tail "$out"
  for line in "$@"; do say "$line"; done
  finish "$code" FAIL "$CURRENT_STEP"
}

# command_step <step> <config key>: run the configured command from the worktree root; empty = SKIP.
command_step() {
  local cmd=${!2}
  begin_step "$1" "$cmd"
  if [ -z "$cmd" ]; then step_line SKIP "$2 is empty"; return 0; fi
  run_logged "$1" "$FACTORY_ROOT" "$cmd"
  [ "$RC" -eq 0 ] || fail_step 1 "exit $RC" "$OUT_FILE"
  step_line PASS
}

# dep_dir_expected <root> <dir>: node_modules / .venv only count as missing when <root> uses that ecosystem;
# other dep dirs always count.
dep_dir_expected() {
  case $2 in
    node_modules) [ -f "$1/package.json" ] ;;
    .venv | venv) [ -f "$1/pyproject.toml" ] || [ -n "$(ls "$1"/requirements*.txt 2>/dev/null)" ] ;;
    *) return 0 ;;
  esac
}

# A dep dir <root> should have and doesn't, or nothing.
missing_dep_dir() {
  local d
  for d in $FACTORY_DEP_DIRS; do
    if dep_dir_expected "$1" "$d" && [ ! -e "$1/$d" ]; then echo "$d"; return 0; fi
  done
  return 1
}

# The stamp describes the manifests, so check the required npm packages are still on disk.
missing_npm_package() {
  local d project lock entries entry
  for d in $FACTORY_DEP_DIRS; do
    case $d in node_modules|*/node_modules) ;; *) continue ;; esac
    project="${d%node_modules}"
    lock="$FACTORY_ROOT/${project}npm-shrinkwrap.json"
    [ -f "$lock" ] || lock="$FACTORY_ROOT/${project}package-lock.json"
    [ -f "$lock" ] || continue
    entries=$(jq -r '.packages // {} | to_entries[] | select((.key | startswith("node_modules/")) and (.value.optional != true)) | .key' "$lock") || {
      printf 'could not inspect %s\n' "${lock#"$FACTORY_ROOT/"}"
      return 0
    }
    while IFS= read -r entry; do
      [ -n "$entry" ] || continue
      if [ ! -f "$FACTORY_ROOT/$project$entry/package.json" ]; then
        printf '%s is missing\n' "$project$entry"
        return 0
      fi
    done <<EOF
$entries
EOF
  done
  return 1
}

install_step() {
  local reason= missing fp stamp
  begin_step install "$FACTORY_INSTALL_CMD"
  if [ -z "$FACTORY_INSTALL_CMD" ]; then step_line SKIP "FACTORY_INSTALL_CMD is empty"; return 0; fi
  if [ -n "$CI_MODE" ]; then reason="--ci"
  elif missing=$(missing_dep_dir "$FACTORY_ROOT"); then reason="$missing is missing"; fi
  fp=$(factory_manifest_fingerprint "$FACTORY_ROOT")
  # The last successful install in this worktree, so a changed lockfile installs once, not on every run.
  stamp=$(factory_install_stamp "$FACTORY_ROOT")
  if [ -z "$reason" ] && [ "$fp" != "$(cat "$stamp" 2>/dev/null)" ]; then
    if [ -f "$stamp" ]; then reason="manifests changed since the last install"
    else reason="no install recorded for this worktree"; fi
  fi
  if [ -z "$reason" ]; then reason=$(missing_npm_package) || reason=; fi
  if [ -z "$reason" ]; then step_line SKIP "deps up to date"; return 0; fi
  log "install: $reason"
  run_logged install "$FACTORY_ROOT" "$FACTORY_INSTALL_CMD"
  [ "$RC" -eq 0 ] || fail_step 1 "exit $RC" "$OUT_FILE"
  step_line PASS "$reason"
  printf '%s\n' "$fp" >"$stamp"
}

# make_worktree <kind> <commit>: a detached worktree at $TMP_WT/wt, outside the git dir (jest ignores every path
# containing /.git/, which would make the red proof vacuous). Removed on exit, and pruned by the next gate if killed.
make_worktree() {
  TMP_WT=$(mktemp -d "$TMP_ROOT/factory-$1-$$.XXXXXX") || config_error "can't create a temp dir in $TMP_ROOT"
  if ! git -c core.hooksPath=/dev/null worktree add -q --detach "$TMP_WT/wt" "$2" >>"$LOG" 2>&1; then
    remove_worktree
    config_error "can't create a temporary worktree at $2 (see $LOG_SHOWN)"
  fi
  LAST_WT="$TMP_WT/wt"
  LAST_WT_REAL=$(cd "$LAST_WT" && pwd -P)
}

link_deps() {   # link_deps <from> <to>: symlink each existing FACTORY_DEP_DIRS entry
  local d
  for d in $FACTORY_DEP_DIRS; do
    [ -e "$1/$d" ] && [ ! -e "$2/$d" ] && [ ! -L "$2/$d" ] || continue
    mkdir -p "$(dirname "$2/$d")" && ln -s "$1/$d" "$2/$d"
  done
}

# collected_nothing <exit code> <output>: the runner found no tests to run.
collected_nothing() {
  [ "$1" -eq 5 ] && return 0   # pytest
  grep -qiE 'no tests? (files? )?(were )?found|no test (files|modules|suites) found|no tests (ran|to run)|collected 0 items|ran 0 tests' "$2"
}

ran_no_tests() {   # ran_no_tests <where>
  fail_step 1 "red proof ran no tests" "$OUT_FILE" \
    "gate: FACTORY_TEST_FILES_CMD ran no tests $1 from: ${RP_FILES[*]}" \
    "      A run that finds nothing proves nothing. Put the tests where the runner looks (its include or" \
    "      testpaths config), or make FACTORY_TEST_FILES_CMD accept file paths."
}

# The red proof's git-only part: find the tests-first commit and its test files. It runs before the lock and the
# build, so a missing tests commit (exit 4) or one without test files (exit 3) fails in seconds.
RP_SKIP= RP_SHA= RP_SHORT=
red_proof_prepare() {
  local want sha short f d
  if [ -n "$NO_RED" ]; then RP_SKIP="--no-red"
  elif [ "$NO_TESTS" = 1 ]; then RP_SKIP="no-tests issue"
  elif [ -z "$ISSUE" ]; then RP_SKIP="no issue number: not on an agent/<N>- or human/<N>- branch, no --issue"
  fi
  [ -z "$RP_SKIP" ] || return 0
  begin_step red-proof

  want="test(#$ISSUE): acceptance tests"
  sha=$(git log --reverse --format='%H %s' "$MB..HEAD" | while read -r f d; do
    [ "$d" = "$want" ] && { echo "$f"; break; }
  done)
  [ -n "$sha" ] || fail_step 4 "no tests-first commit" "" \
    "gate: no \`$want\` commit between $BASE_NAME and HEAD. Commit the acceptance tests before the" \
    "      implementation (AGENTS.md W2). If the issue is labelled no-tests, run with FACTORY_NO_TESTS=1."
  short=$(git rev-parse --short "$sha")

  RP_FILES=()
  while IFS= read -r f; do
    [ -n "$f" ] && RP_FILES[${#RP_FILES[@]}]=$f
  done <<EOS
$(git -c core.quotePath=false diff-tree --no-commit-id --name-only -r --root --diff-filter=AM "$sha" | grep -E "$FACTORY_TEST_PATTERN")
EOS
  log "red-proof: $short $want: ${RP_FILES[*]:-}"
  [ ${#RP_FILES[@]} -gt 0 ] || fail_step 3 "no test files" "" \
    "gate: the tests-first commit $short adds no files matching FACTORY_TEST_PATTERN ($FACTORY_TEST_PATTERN)."
  HEAD_FILES=()
  for f in "${RP_FILES[@]}"; do [ -f "$f" ] && HEAD_FILES[${#HEAD_FILES[@]}]=$f; done
  [ ${#HEAD_FILES[@]} -gt 0 ] || fail_step 3 "the tests-first test files are gone at HEAD" "" \
    "gate: ${RP_FILES[*]} no longer exist. Acceptance tests change only with a reason; they're never deleted (AGENTS.md W5)."
  RP_SHA=$sha RP_SHORT=$short
}

red_proof() {
  local sha=$RP_SHA short=$RP_SHORT
  begin_step red-proof
  if [ -n "$RP_SKIP" ]; then step_line SKIP "$RP_SKIP"; return 0; fi

  # Red: at the tests-first commit, without the feature, the new tests must fail.
  make_worktree redproof "$sha"
  link_deps "$FACTORY_ROOT" "$TMP_WT/wt"
  run_logged red-proof "$TMP_WT/wt" "$FACTORY_TEST_FILES_CMD \"\$@\"" "${RP_FILES[@]}"
  remove_worktree
  case $RC in
    126 | 127)
      step_line FAIL "test command not runnable, exit $RC"
      show_tail "$OUT_FILE"
      config_error "FACTORY_TEST_FILES_CMD couldn't run in the red-proof worktree (exit $RC), so its failure proves nothing. Check FACTORY_TEST_FILES_CMD and that FACTORY_DEP_DIRS lists your dependency dirs."
      ;;
  esac
  collected_nothing "$RC" "$OUT_FILE" && ran_no_tests "at $short"
  [ "$RC" -ne 0 ] || fail_step 3 "the acceptance tests pass without the feature" "$OUT_FILE" \
    "gate: at $short (tests only, no feature) these tests passed: ${RP_FILES[*]}" \
    "      A test that passes without the feature can't detect it. Make each assert the criterion's real outcome."

  # Green: the same files at HEAD, in the real worktree. Proves the command finds and runs them.
  run_logged red-proof-head "$FACTORY_ROOT" "$FACTORY_TEST_FILES_CMD \"\$@\"" "${HEAD_FILES[@]}"
  collected_nothing "$RC" "$OUT_FILE" && ran_no_tests "at HEAD"
  [ "$RC" -eq 0 ] || fail_step 1 "the acceptance tests fail at HEAD, exit $RC" "$OUT_FILE"
  step_line PASS "${#RP_FILES[@]} test file(s) fail at $short and pass at HEAD"
}

# Added lines of <merge-base>..HEAD → "path:line: problem". Everywhere: private keys, key-shaped strings, conflict
# markers, absolute home paths. Outside docs: test focus/skip markers, and lint/type suppressions without a reason
# on the same line. The matched text is never printed, so a leaked key doesn't spread into logs and PR comments.
scan_added_lines() {
  git -c core.quotePath=false diff -U0 --no-color --no-ext-diff --no-textconv "$MB" HEAD | perl -ne '
    BEGIN {
      @everywhere = (
        [qr/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/,                         "private key"],
        [qr/(?<![A-Za-z0-9])(?:AKIA|ASIA)[0-9A-Z]{16}(?![A-Za-z0-9])/,           "AWS access key id"],
        [qr/(?<![A-Za-z0-9_-])sk-(?=[A-Za-z0-9_-]*[0-9])[A-Za-z0-9_-]{20,}/,       "API key (sk-...)"],
        [qr/(?<![A-Za-z0-9])[sr]k_live_[0-9A-Za-z]{10,}/,                         "Stripe live key"],
        [qr/(?<![A-Za-z0-9])gh[pousr]_[A-Za-z0-9]{36,}/,                          "GitHub token"],
        [qr/github_pat_[A-Za-z0-9_]{22,}/,                                        "GitHub token"],
        [qr/(?<![A-Za-z0-9])xox[bpars]-[A-Za-z0-9-]{10,}/,                        "Slack token"],
        [qr/(?<![A-Za-z0-9])AIza[0-9A-Za-z_-]{35}/,                               "Google API key"],
        [qr/^(?:<{7}|>{7}|\|{7})(?: |$)/,                                         "conflict marker"],
        [qr{/(?:Users/(?!Shared/)|home/(?!(?:node|runner|vscode|codespace)/))[A-Za-z0-9._-]+/|(?<![A-Za-z])[A-Za-z]:\\{1,2}Users\\{1,2}(?!(?:Public|Default)\\)[^\\/\s"\x27]+\\},
                                                       "absolute home path committed; use a relative path"],
      );
      # Written so that none of these lines matches itself.
      $focus = qr/(?:\b(?:describe|context|suite|it|test|bench|specify)\.(?:only|skip|skipIf|todo|fixme)\b|\b(?:xit|xdescribe|xtest|xcontext|fit|fdescribe|ftest)\s*\(|\@pytest\.mark\.(?:skip|skipif|xfail)\b|\bpytest\.skip\s*\(|\@unittest\.skip|\.skipTest\s*\(|\bt\.Skip(?:Now|f)?\s*\(|#\[ignore\])/;
      $suppress = qr/(?:eslint-disabl[e](?:-next-line|-line)?\b|\@ts-(?:ignore|expect-error|nocheck)\b|#\s*(?:noqa|type:\s*ignore|pyright:\s*ignore|pylint:\s*disable|mypy:\s*ignore|pragma:\s*no\s+cover)|\/\/\s*nolint\b|#\[allow\()/;
      $reason = qr/(?:\s--\s*\S|reason\s*[:=]\s*\S)/i;
      $doc_re = qr/\.(?:md|mdx|markdown|rst|txt|adoc)$/i;
    }
    if (/^diff --git /) { $hunk = 0; next }
    if (!$hunk && /^\+\+\+ (?:b\/)?(.*)$/) { $file = $1; $doc = $file =~ $doc_re; next }
    if (/^@@ -\S+ \+(\d+)/) { $line = $1; $hunk = 1; next }
    next unless $hunk && s/^\+//;
    chomp;
    for $c (@everywhere) { if ($_ =~ $c->[0]) { print "$file:$line: $c->[1]\n"; last } }
    if (!$doc) {
      print "$file:$line: test focus/skip marker (every test must run; a skipped test cannot fail)\n" if $_ =~ $focus;
      if ($_ =~ $suppress && substr($_, $+[0]) !~ $reason) {
        print "$file:$line: suppression without a reason (add \" -- why\" or \"reason: why\" on the same line)\n";
      }
    }
    $line++;
  '
}

# Lint, type and test-runner config: changes are allowed but flagged for the reviewer (AGENTS.md W5).
# pyproject.toml counts only when a [tool.ruff|pytest|mypy] section changed.
CHECK_CONFIG_RE='(^|/)(\.eslintrc(\.[a-z]+)?|eslint\.config\.[cm]?[jt]s|\.prettierrc(\.[a-z]+)?|prettier\.config\.[cm]?[jt]s|biome\.jsonc?|tsconfig([.-][^/]*)?\.json|jsconfig\.json|(vitest|vite|jest|playwright|cypress)\.config\.[cm]?[jt]s|vitest\.workspace\.[a-z]+|jest\.config\.json|pytest\.ini|tox\.ini|setup\.cfg|\.flake8|\.?ruff\.toml|\.?mypy\.ini|pyrightconfig\.json|\.golangci\.ya?ml)$'

tool_sections() {   # tool_sections <rev> <path>: the [tool.ruff|pytest|mypy] tables of a TOML file at <rev>
  git show "$1:$2" 2>/dev/null | perl -ne 'if (/^\s*\[/) { $on = /^\s*\[+\s*tool\.(?:ruff|pytest|mypy)\b/ } print if $on'
}

hygiene() {
  local out="$WORK/hygiene.out" status f
  begin_step hygiene "$BASE_NAME@${MB:0:7}..HEAD"
  CHANGED=$(git -c core.quotePath=false diff --name-status --no-renames "$MB" HEAD)
  printf '%s\n' "$CHANGED" | while IFS='	' read -r status f; do
    [ -n "$f" ] || continue
    if printf '%s\n' "$f" | grep -qE "$CHECK_CONFIG_RE"; then
      say "WARN check-config $f"
    elif [ "${f##*/}" = pyproject.toml ] && [ "$(tool_sections "$MB" "$f")" != "$(tool_sections HEAD "$f")" ]; then
      say "WARN check-config $f"
    fi
  done
  {
    printf '%s\n' "$CHANGED" | while IFS='	' read -r status f; do
      [ "$status" = D ] && continue
      case ${f##*/} in
        .env.example) ;;
        .env | .env.*) echo "$f: committed env file (secrets live in an untracked .env; placeholders go in .env.example)" ;;
      esac
    done
    if [ "${FACTORY_AGENT:-}" = 1 ]; then
      printf '%s\n' "$CHANGED" | cut -f2 | grep -E "$FACTORY_PROTECTED" |
        sed 's|$|: protected path; agents may not change it (docs/factory.md)|'
    fi
    scan_added_lines
  } >"$out" 2>&1
  cat "$out" >>"$LOG"
  [ -s "$out" ] && fail_step 1 "$(wc -l <"$out" | tr -d ' ') problem(s)" "$out"
  step_line PASS
}

# --demo: the demo smoke test at a ref, in its own worktree, with DEMO_MODE=fixtures. Deps come from
# FACTORY_INSTALL_CMD run in that worktree (Turbopack rejects a node_modules that resolves outside it, #101);
# with an empty install command, FACTORY_DEP_DIRS are symlinked from the main checkout.
demo() {
  local at wt
  at=$(git rev-parse --short "$DEMO_SHA")
  begin_step demo "$FACTORY_DEMO_CMD"
  if [ -z "$FACTORY_DEMO_CMD" ]; then step_line SKIP "FACTORY_DEMO_CMD is empty"; finish 0 PASS demo; fi
  make_worktree demo "$DEMO_SHA"
  wt="$TMP_WT/wt"
  if [ -n "$FACTORY_INSTALL_CMD" ]; then
    run_logged demo-install "$wt" "$FACTORY_INSTALL_CMD"
    [ "$RC" -eq 0 ] || fail_step 1 "install exit $RC at $at" "$OUT_FILE"
  else
    log "demo: FACTORY_INSTALL_CMD is empty; symlinking dep dirs from the main checkout"
    link_deps "$FACTORY_MAIN" "$wt"
  fi
  run_logged demo "$wt" "export DEMO_MODE=fixtures; $FACTORY_DEMO_CMD"
  remove_worktree
  [ "$RC" -eq 0 ] || fail_step 1 "exit $RC at $at" "$OUT_FILE"
  step_line PASS "at $at"
  finish 0 PASS demo
}

log ""
log "=== $(date -u +%Y-%m-%dT%H:%M:%SZ) gate head=$(git rev-parse --short HEAD) $RUN_INFO pid=$$"
[ -n "$DEMO" ] || red_proof_prepare
acquire_lock || config_error "can't take the gate lock (see $LOG_SHOWN)"
prune_stale_worktrees
[ -n "$DEMO" ] && demo
install_step
command_step build FACTORY_BUILD_CMD
command_step typecheck FACTORY_TYPECHECK_CMD
command_step lint FACTORY_LINT_CMD
red_proof
command_step test FACTORY_TEST_CMD
hygiene
finish 0 PASS all
