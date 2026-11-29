#!/usr/bin/env bash
# Tests for scripts/factory/gate.sh. Standalone: `bash scripts/factory/test/gate.test.sh`; exits non-zero on failure.
# Each test builds a throwaway git repo with a fake test runner whose verdict depends on file contents:
# a test file lists strings that must appear in src/app.txt.
set -u

HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/lib-gate.sh"
GATE="$HERE/../gate.sh"
SH=${GATE_TEST_BASH:-/bin/bash}   # run the gate under macOS's Bash 3.2 by default

t_clean_env
TMP=$(mktemp -d "${TMPDIR:-/tmp}/gate-test.XXXXXX")
TMP=$(cd "$TMP" && pwd -P)
trap 'rm -rf "$TMP"' EXIT
export TMPDIR="$TMP/tmp"   # the gate's red-proof worktrees land here, so tests can see leftovers
mkdir -p "$TMPDIR"

# mk_repo <name>: fresh repo on main with the fake runner and a passing old test; cd into it.
mk_repo() {
  R="$TMP/$1"
  mkdir -p "$R/src" "$R/tests" && cd "$R" || exit 1
  git init -q -b main
  cat >fake-test.sh <<'EOS'
#!/bin/sh
# fake runner: each test file lists strings that src/app.txt must contain
echo "args: $*"
if [ -e deps/marker ]; then echo "deps: yes"; else echo "deps: no"; fi
[ $# -gt 0 ] || set -- $(git ls-files '*.test.txt')
[ $# -gt 0 ] || { echo "no tests found"; exit 1; }
rc=0
for f in "$@"; do
  while IFS= read -r want; do
    if grep -q "$want" src/app.txt 2>/dev/null; then echo "ok $f $want"; else echo "not ok $f $want"; rc=1; fi
  done <"$f"
done
exit $rc
EOS
  echo base >src/app.txt
  echo base >tests/old.test.txt
  git add fake-test.sh src/app.txt tests/old.test.txt
  git commit -qm "chore: base"
}

# tests_commit <N> <want>: the tests-first commit for issue N (one test file + a stub).
tests_commit() {
  echo "$2" >"tests/t$1.test.txt"
  echo stub >"src/stub$1.txt"
  git add "tests/t$1.test.txt" "src/stub$1.txt"
  git commit -qm "test(#$1): acceptance tests"
}

# implement <N> <text>: a feature commit that makes the tests pass.
implement() {
  echo "$2" >>src/app.txt
  git add src/app.txt
  git commit -qm "feat(#$1): implement"
}

# feature_repo <name> <N>: repo on agent/<N>-thing with a proper tests-first commit and a passing implementation.
feature_repo() {
  mk_repo "$1"
  git checkout -q -b "agent/$2-thing"
  tests_commit "$2" "feature-$2"
  implement "$2" "feature-$2"
}

# gate [args…]: run the gate (killed after 120 s, exit 142, so a hang can't stall the suite); sets OUT and RC.
gate() {
  OUT=$(FACTORY_TEST_CMD=${FACTORY_TEST_CMD-sh fake-test.sh} perl -e 'alarm 120; exec @ARGV' "$SH" "$GATE" "$@" 2>&1 </dev/null)
  RC=$?
}

state_dir() { echo "$(git rev-parse --path-format=absolute --git-common-dir)/factory"; }
gate_log() {   # gate_log <N|none|demo>
  case $1 in demo) cat "$(state_dir)/logs/demo/gate.log" ;; *) cat "$(state_dir)/logs/issue-$1/gate.log" ;; esac 2>/dev/null
}
worktree_count() { git worktree list --porcelain | grep -c '^worktree '; }
leftovers() { ls "$TMPDIR" | grep -c -E 'factory-(redproof|demo)'; }
last_line() { printf '%s\n' "$OUT" | tail -n 1; }
assert_last() { case "$(last_line)" in "$1 "*s) ;; *) t_fail "summary line: expected [$1 …s], got [$(last_line)]" ;; esac; }

# ---------------------------------------------------------------------------------------------------------

t_begin "happy path: steps in order, one line each, GATE PASS"
feature_repo happy 7
STEPS="$TMP/happy.steps"
FACTORY_BUILD_CMD="echo build >>'$STEPS'" FACTORY_TYPECHECK_CMD="echo typecheck >>'$STEPS'" \
  FACTORY_LINT_CMD="echo lint >>'$STEPS'" gate
assert_eq 0 "$RC" "exit code"
assert_eq "build typecheck lint" "$(tr '\n' ' ' <"$STEPS" | sed 's/ $//')" "step order"
steps=$(printf '%s\n' "$OUT" | sed -n -E 's/^(PASS|FAIL|SKIP) ([a-z-]+) [0-9]+s.*/\1 \2/p' | tr '\n' ',')
assert_eq "SKIP install,PASS build,PASS typecheck,PASS lint,PASS red-proof,PASS test,PASS hygiene," "$steps" "step lines"
assert_last "GATE PASS all"
assert_not_contains "$OUT" "ok tests/" "passing step output stays out of stdout"
assert_contains "$(gate_log 7)" "ok tests/t7.test.txt feature-7" "full output kept in gate.log"
assert_contains "$(gate_log 7)" "GATE PASS all" "summary in gate.log"
t_end

t_begin "red proof runs only the test files the tests-first commit added or changed"
log=$(gate_log 7)
assert_contains "$log" "args: tests/t7.test.txt" "red proof args"
assert_not_contains "$log" "args: tests/t7.test.txt tests/old.test.txt" "old tests not passed"
assert_not_contains "$log" "stub7" "stubs not passed"
t_end

t_begin "log appends one record per run"
gate
assert_eq 2 "$(gate_log 7 | grep -c '^GATE PASS')" "records in gate.log"
t_end

t_begin "stop at the first failure; failing output on stdout; exit 1"
STEPS="$TMP/stop.steps"
: >"$STEPS"
FACTORY_BUILD_CMD="echo build >>'$STEPS'" FACTORY_TYPECHECK_CMD="echo typecheck >>'$STEPS'; echo 'TS2322: boom'; exit 3" \
  FACTORY_LINT_CMD="echo lint >>'$STEPS'" gate
assert_eq 1 "$RC" "exit code"
assert_eq "build typecheck" "$(tr '\n' ' ' <"$STEPS" | sed 's/ $//')" "lint never ran"
assert_contains "$OUT" "FAIL typecheck" "step line"
assert_contains "$OUT" "TS2322: boom" "failing output shown"
assert_not_contains "$OUT" "red-proof" "later steps not reported"
assert_last "GATE FAIL typecheck"
t_end

t_begin "a failing full suite fails the gate with exit 1"
cd "$TMP/happy" && git checkout -q -b agent/7-broken && echo "never-there" >>tests/old.test.txt
git commit -qam "feat(#7): break the old test"
gate
assert_eq 1 "$RC" "exit code"
assert_contains "$OUT" "not ok tests/old.test.txt never-there" "failing test output"
assert_last "GATE FAIL test"
git checkout -q agent/7-thing
t_end

t_begin "empty commands are skipped"
gate
assert_contains "$OUT" "SKIP build 0s" "build skipped"
assert_contains "$OUT" "SKIP typecheck 0s" "typecheck skipped"
assert_contains "$OUT" "SKIP lint 0s" "lint skipped"
assert_eq 0 "$RC" "exit code"
t_end

t_begin "red proof: tests that already pass at the tests-first commit → exit 3"
mk_repo vacuous
git checkout -q -b agent/3-weak
echo "base" >tests/t3.test.txt        # asserts something that's already true
git add tests/t3.test.txt && git commit -qm "test(#3): acceptance tests"
implement 3 "feature-3"
gate
assert_eq 3 "$RC" "exit code"
assert_contains "$OUT" "FAIL red-proof" "step line"
assert_contains "$OUT" "ok tests/t3.test.txt base" "shows which tests passed"
assert_last "GATE FAIL red-proof"
assert_eq 1 "$(worktree_count)" "temp worktree removed after a failed proof"
assert_eq 0 "$(leftovers)" "no temp dirs left"
t_end

t_begin "no tests-first commit → exit 4"
mk_repo notests
git checkout -q -b agent/8-feature
implement 8 "feature-8"
gate
assert_eq 4 "$RC" "exit code"
assert_contains "$OUT" "test(#8): acceptance tests" "message names the missing commit"
assert_last "GATE FAIL red-proof"
t_end

t_begin "--no-red skips the red proof"
gate --no-red
assert_eq 0 "$RC" "exit code"
assert_contains "$OUT" "SKIP red-proof" "skip line"
t_end

t_begin "FACTORY_NO_TESTS=1 skips the red proof and allows an empty FACTORY_TEST_CMD"
FACTORY_NO_TESTS=1 gate
assert_eq 0 "$RC" "exit code with a suite"
assert_contains "$OUT" "SKIP red-proof" "skip line"
assert_contains "$OUT" "PASS test" "suite still runs"
FACTORY_NO_TESTS=1 FACTORY_TEST_CMD= gate
assert_eq 0 "$RC" "exit code without a suite"
assert_contains "$OUT" "SKIP test" "suite skipped"
t_end

t_begin "empty FACTORY_TEST_CMD (config not filled) → exit 2"
FACTORY_TEST_CMD= gate
assert_eq 2 "$RC" "exit code"
assert_contains "$OUT" "FACTORY_TEST_CMD" "message names the key"
assert_contains "$OUT" "factory.config" "message says where to fill it"
assert_last "GATE FAIL unconfigured"
t_end

t_begin "usage errors → exit 2"
gate --bogus
assert_eq 2 "$RC" "unknown flag"
gate --issue
assert_eq 2 "$RC" "missing issue number"
gate --issue abc
assert_eq 2 "$RC" "non-numeric issue"
t_end

t_begin "no issue derivable (main, feature/x) → red proof skipped with a SKIP line"
git checkout -q main
gate
assert_eq 0 "$RC" "exit code on main"
assert_contains "$OUT" "SKIP red-proof" "skip line on main"
git checkout -q -b feature/no-number
gate
assert_eq 0 "$RC" "exit code on feature/no-number"
assert_contains "$OUT" "SKIP red-proof" "skip line on feature/no-number"
assert_contains "$(gate_log none)" "GATE PASS" "logged under issue-none"
t_end

t_begin "--issue overrides the branch; human/<N>- branches work"
mk_repo human
git checkout -q -b human/9-by-hand
tests_commit 9 "feature-9"
implement 9 "feature-9"
gate
assert_eq 0 "$RC" "human branch"
assert_contains "$OUT" "PASS red-proof" "red proof ran"
git checkout -q -b feature/renamed
gate --issue 9
assert_eq 0 "$RC" "--issue on an unnumbered branch"
assert_contains "$OUT" "PASS red-proof" "red proof ran via --issue"
gate --issue 10
assert_eq 4 "$RC" "--issue wins over the branch"
t_end

t_begin "--ci takes the issue from GITHUB_HEAD_REF (detached checkout)"
git checkout -q --detach human/9-by-hand
GITHUB_HEAD_REF=human/9-by-hand gate --ci
assert_eq 0 "$RC" "exit code"
assert_contains "$OUT" "PASS red-proof" "red proof ran"
gate --ci
assert_contains "$OUT" "SKIP red-proof" "no head ref, detached → skip"
t_end

t_begin "install runs when a dep dir is missing or a manifest changed, else SKIP"
feature_repo install 5
ILOG="$TMP/install.log"
export FACTORY_INSTALL_CMD="mkdir -p deps && echo install >>'$ILOG'"
FACTORY_DEP_DIRS=deps gate
assert_contains "$OUT" "PASS install" "dep dir missing → install"
FACTORY_DEP_DIRS=deps gate
assert_contains "$OUT" "SKIP install" "deps present, manifests unchanged → skip"
FACTORY_DEP_DIRS="node_modules .venv deps" gate
assert_contains "$OUT" "SKIP install" "node_modules/.venv not expected without package.json/pyproject"
echo '{"name":"x"}' >package.json && git add package.json && git commit -qm "feat(#5): add a dependency"
FACTORY_DEP_DIRS=deps gate
assert_contains "$OUT" "PASS install" "package.json changed vs merge-base → install"
FACTORY_DEP_DIRS=deps gate
assert_contains "$OUT" "SKIP install" "same manifests already installed → skip"
FACTORY_DEP_DIRS="node_modules deps" gate
assert_contains "$OUT" "PASS install" "package.json present, node_modules missing → install"
FACTORY_DEP_DIRS=deps gate --ci
assert_contains "$OUT" "PASS install" "--ci always installs"
assert_eq 4 "$(wc -l <"$ILOG" | tr -d ' ')" "install count"
FACTORY_INSTALL_CMD="echo 'npm ERR! boom'; exit 1" FACTORY_DEP_DIRS=nope gate
assert_eq 1 "$RC" "failing install → exit 1"
assert_contains "$OUT" "npm ERR! boom" "install output shown"
unset FACTORY_INSTALL_CMD
t_end

t_begin "red-proof worktree gets dep dirs symlinked, and they survive its removal"
mkdir -p deps && echo real >deps/marker
FACTORY_DEP_DIRS="deps missing-dir" gate
assert_eq 0 "$RC" "exit code"
assert_contains "$(gate_log 5 | sed -n '/^--- red-proof/,/^--- test/p')" "deps: yes" "deps visible in the red-proof worktree"
assert_eq real "$(cat deps/marker 2>/dev/null)" "real dep dir intact"
assert_eq 1 "$(worktree_count)" "temp worktree removed after a pass"
assert_eq 0 "$(leftovers)" "no temp dirs left"
t_end

t_begin "a test command missing in the red-proof worktree (exit 127) is a config error, not a red proof"
FACTORY_TEST_FILES_CMD="./not-installed-runner" gate
assert_eq 2 "$RC" "exit code"
assert_contains "$OUT" "FACTORY_DEP_DIRS" "message points at dep dirs"
t_end

t_begin "install runs after the branch merges a main that added a dependency, though its manifests now match main's (#252)"
mk_repo merge-dep
mkdir -p mobile && echo '{"name":"app"}' >mobile/package.json
git add mobile/package.json && git commit -qm "chore: app manifest"
git checkout -q -b human/252-x && tests_commit 252 feature-252 && implement 252 feature-252
MLOG="$TMP/merge-dep.log"
export FACTORY_INSTALL_CMD="mkdir -p deps && echo install >>'$MLOG'" FACTORY_DEP_DIRS=deps
gate
assert_contains "$OUT" "PASS install" "first run installs at the older main"
git checkout -q main
echo '{"name":"app","dependencies":{"@shopify/react-native-skia":"2.0.0"}}' >mobile/package.json
git commit -qam "feat: main adds a dependency"
git checkout -q human/252-x && git merge -q --no-edit main
gate
assert_eq 0 "$RC" "exit code"
assert_contains "$OUT" "PASS install" "manifests changed since the last install → install"
assert_not_contains "$OUT" "SKIP install" "no stale 'deps up to date'"
t_end

t_begin "a second run with no manifest change still skips the install (#252)"
installs=$(wc -l <"$MLOG" | tr -d ' ')
gate
assert_eq 0 "$RC" "exit code"
assert_contains "$OUT" "SKIP install" "same manifests already installed → skip"
assert_eq "$installs" "$(wc -l <"$MLOG" | tr -d ' ')" "install count unchanged"
unset FACTORY_INSTALL_CMD FACTORY_DEP_DIRS
t_end

# hyg_case <exit code> <path> <content> <what>: hyg_repo in a fresh repo, then the gate must exit <exit code>.
t_begin "a matching install stamp cannot hide a missing locked npm package after a base merge (#313)"
feature_repo stamp-missing-package 313
git checkout -q main
printf '%s\n' '{"name":"app","dependencies":{"canvaskit-wasm":"1.0.0"}}' >package.json
cat >package-lock.json <<'EOF'
{"lockfileVersion":3,"packages":{"":{},"node_modules/canvaskit-wasm":{"version":"1.0.0"},"node_modules/platform-optional":{"version":"1.0.0","optional":true}}}
EOF
git add package.json package-lock.json && git commit -qm "feat: main adds a locked dependency"
git checkout -q agent/313-thing && git merge -q --no-edit main
mkdir -p node_modules/canvaskit-wasm
printf '%s\n' '{"name":"canvaskit-wasm","version":"1.0.0"}' >node_modules/canvaskit-wasm/package.json
INSTALL313="$TMP/install-313.log"
export FACTORY_DEP_DIRS=node_modules
export FACTORY_INSTALL_CMD="mkdir -p node_modules/canvaskit-wasm && echo '{}' >node_modules/canvaskit-wasm/package.json && echo install >>'$INSTALL313'"
gate
assert_eq 0 "$RC" "first gate records a matching stamp"
rm -f node_modules/canvaskit-wasm/package.json
gate
assert_eq 0 "$RC" "re-run after the merge succeeds"
assert_contains "$OUT" "PASS install" "the missing locked package triggers reinstall despite the stamp"
assert_contains "$OUT" "node_modules/canvaskit-wasm" "the gate identifies the missing package"
gate
assert_contains "$OUT" "SKIP install" "after repair, the missing optional package does not trigger install"
assert_eq 2 "$(wc -l <"$INSTALL313" | tr -d ' ')" "only the initial install and repair run"
unset FACTORY_INSTALL_CMD FACTORY_DEP_DIRS
t_end

HYG_N=0
hyg_case() {
  HYG_N=$((HYG_N + 1))
  hyg_repo "hyg-$HYG_N" "$2" "$3"
  gate --no-red   # the red proof has its own tests
  assert_eq "$1" "$RC" "$4"
}

# hyg_repo <name> <path> <content>: a passing issue-6 branch that also commits <content> to <path>.
hyg_repo() {
  feature_repo "$1" 6
  mkdir -p "$(dirname "$2")"
  printf '%s\n' "$3" >"$2"
  git add -f "$2" && git commit -qm "feat(#6): add $2"
}

t_begin "hygiene: committed .env file → exit 1, .env.example is fine"
hyg_case 1 .env.local "API_KEY=x" "exit code"
assert_contains "$OUT" ".env.local" "names the file"
assert_last "GATE FAIL hygiene"
hyg_case 0 .env.example "SPONSOR_API_KEY=" ".env.example allowed"
hyg_case 1 config/.env "X=1" "nested .env caught"
t_end

t_begin "hygiene: key-shaped strings and private keys → exit 1"
# Built at runtime so this file never contains a key shape itself.
aws="AKIA""IOSFODNN7EXAMPLE"
hyg_case 1 src/config.ts "const k = '$aws'" "AWS key"
assert_contains "$OUT" "src/config.ts:1" "file and line"
assert_not_contains "$OUT" "$aws" "the secret itself is not echoed"
hyg_case 1 src/ai.py "key = 'sk-""proj-abc123DEF456ghi789JKL012'" "sk- key"
hyg_case 1 src/pay.js "x = 'sk_""live_4eC39HqLyjWDarjtT1zdp7dc'" "Stripe live key"
hyg_case 1 src/gh.sh "T=ghp""_aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789" "GitHub token"
hyg_case 1 src/s.txt "xox""b-1234567890-abcdefghij" "Slack token"
hyg_case 1 src/g.txt "AI""zaSyA1234567890abcdefghijklmnopqrstuv" "Google API key"
hyg_case 1 certs/server.txt "-----BEGIN RSA ""PRIVATE KEY-----" "private key"
hyg_case 0 src/ui.css ".sk-skeleton-loader-component-wrapper { color: red }" "a CSS class starting with sk- is not a key"
t_end

t_begin "hygiene: conflict markers → exit 1"
hyg_case 1 src/merge.txt "$(printf '%s\n' '<<<<<<'"< HEAD" ours "=======" theirs '>>>>>>'"> main")" "exit code"
assert_contains "$OUT" "src/merge.txt" "names the file"
hyg_case 0 docs/title.md "$(printf 'Title\n=======\n')" "a markdown underline is not a conflict marker"
t_end

t_begin "hygiene: protected paths are an error only with FACTORY_AGENT=1"
hyg_case 0 .github/workflows/x.yml "on: push" "humans may edit protected paths"
FACTORY_AGENT=1 gate
assert_eq 1 "$RC" "agents may not"
assert_contains "$OUT" ".github/workflows/x.yml" "names the path"
t_end

t_begin "hygiene only looks at <merge-base>..HEAD"
mk_repo hyg-base
key="AKIA""IOSFODNN7EXAMPLE"
echo "$key" >old-secret.txt && git add old-secret.txt && git commit -qm "chore: old mess on main"
git checkout -q -b agent/11-x && tests_commit 11 feature-11 && implement 11 feature-11
gate
assert_eq 0 "$RC" "pre-existing problems on base are not this branch's"
t_end

# wait_for <seconds> <command…>: poll until the command succeeds.
wait_for() {
  local n=$(($1 * 10)); shift
  while [ "$n" -gt 0 ]; do "$@" && return 0; sleep 0.1; n=$((n - 1)); done
  return 1
}
gone() { ! kill -0 "$1" 2>/dev/null; }
has_redproof_wt() { git worktree list --porcelain | grep -q 'factory-redproof'; }

# signal_gate <signal> <expected exit>: interrupt a gate mid red-proof; the worktree and the step's children must go.
signal_gate() {
  # perl resets SIGINT to default: background jobs of a non-interactive shell start with it ignored.
  FACTORY_TEST_CMD="sh fake-test.sh" FACTORY_TEST_FILES_CMD="sleep 37; sh fake-test.sh" \
    perl -e '$SIG{INT} = "DEFAULT"; exec @ARGV' "$SH" "$GATE" >"$TMP/sig.out" 2>&1 </dev/null &
  local pid=$!
  wait_for 10 has_redproof_wt || t_fail "red-proof worktree never appeared"
  sleep 0.3
  kill -"$1" "$pid"
  wait_for 5 gone "$pid" || { t_fail "gate still running 5s after SIG$1"; kill -9 "$pid"; }
  wait "$pid"
  assert_eq "$2" "$?" "exit code after SIG$1"
  assert_eq 1 "$(worktree_count)" "worktree removed after SIG$1"
  assert_eq 0 "$(leftovers)" "no temp dirs after SIG$1"
  if pgrep -f 'sleep 37' >/dev/null; then t_fail "step child survived SIG$1"; pkill -f 'sleep 37'; fi
  assert_contains "$(cat "$TMP/sig.out")" "GATE FAIL red-proof" "summary line after SIG$1"
}

t_begin "Ctrl-C / SIGTERM mid red proof: temp worktree removed, step processes killed"
feature_repo signals 12
signal_gate INT 130
signal_gate TERM 143
t_end

t_begin "stale red-proof worktrees from a killed gate are pruned on the next run"
dead=$(sh -c 'echo $$')
stale="$TMPDIR/factory-redproof-$dead.abc123"
mkdir -p "$stale" && git worktree add -q --detach "$stale/wt" HEAD
gate
assert_eq 0 "$RC" "exit code"
assert_eq 1 "$(worktree_count)" "stale worktree removed"
[ -e "$stale" ] && t_fail "stale dir still there"
t_end

# lock_pair <tool>: two gates at once on one clone; the second must wait and say who holds the lock.
lock_pair() {
  local marks="$TMP/lock-$1.marks"
  : >"$marks"
  export FACTORY_LOCK_TOOL=$1
  FACTORY_TEST_CMD="echo start \$\$ >>'$marks'; sleep 2; echo end >>'$marks'; sh fake-test.sh" FACTORY_NO_TESTS=1 \
    "$SH" "$GATE" >"$TMP/lock-a.out" 2>&1 </dev/null &
  local a=$!
  wait_for 10 grep -q start "$marks" || t_fail "first gate never started its suite"
  FACTORY_TEST_CMD="echo start >>'$marks'; echo end >>'$marks'; sh fake-test.sh" FACTORY_NO_TESTS=1 gate
  wait "$a"
  assert_eq 0 "$?" "first gate ($1)"
  assert_eq 0 "$RC" "second gate ($1)"
  assert_contains "$OUT" "waiting for gate lock held by $a" "waiting message ($1)"
  assert_eq "start end start end" "$(awk '{print $1}' "$marks" | tr '\n' ' ' | sed 's/ $//')" "no overlap ($1)"
  unset FACTORY_LOCK_TOOL
}

t_begin "one gate at a time: default lock (flock or perl flock)"
feature_repo lock 13
lock_pair auto
t_end

t_begin "one gate at a time: mkdir fallback"
lock_pair mkdir
t_end

t_begin "mkdir fallback: a lock left by a dead process is taken over"
dead=$(sh -c 'echo $$')
lockd="$(state_dir)/locks/gate.lock.d"
mkdir -p "$lockd" && echo "$dead" >"$lockd/pid"
OUT=$(FACTORY_LOCK_TOOL=mkdir FACTORY_TEST_CMD="sh fake-test.sh" perl -e 'alarm 20; exec @ARGV' "$SH" "$GATE" 2>&1 </dev/null)
RC=$?
assert_eq 0 "$RC" "exit code (142 = hung on the stale lock)"
[ -d "$lockd" ] && t_fail "lock dir not released"
t_end


t_begin "hygiene: new focus/skip markers → exit 1 (pre-existing ones, look-alikes and docs are fine)"
only=".on""ly(" skip=".sk""ip("
hyg_case 1 tests/a.test.ts "it${only}'works', () => {})" "focused it"
assert_contains "$OUT" "tests/a.test.ts:1: test focus/skip marker" "names file, line and problem"
hyg_case 1 tests/b.spec.js "describe${skip}'x', () => {})" "skipped describe"
hyg_case 1 tests/c.test.js "x""it('x', () => {})" "xit"
hyg_case 1 tests/test_api.py "@pytest.mark.sk""ip(reason='later')" "pytest skip mark"
hyg_case 1 e2e/demo.ts "test${only}'demo path', async () => {})" "focused test outside FACTORY_TEST_PATTERN"
hyg_case 0 src/stream.ts "source${skip}3)" "a .skip( call that isn't a test marker"
hyg_case 0 tests/README.md "Never use \`it${only}\`." "markdown"
mk_repo hyg-oldskip
echo "it${skip}'flaky', () => {})" >tests/old.spec.js && git add tests/old.spec.js && git commit -qm "chore: skipped on main"
git checkout -q -b agent/16-x && tests_commit 16 feature-16 && implement 16 feature-16
gate
assert_eq 0 "$RC" "a skip already on the base isn't this branch's"
t_end

t_begin "hygiene: lint/type suppressions need a reason on the same line"
ed="eslint-""disable" tsi="@ts-""ignore" nq="# no""qa" ti="# type: ""ignore" pc="# pragma: no ""cover" ra="#[al""low("
for bad in "// $ed-next-line no-console" "/* $ed */" "// $tsi" "x = 1  $nq" "x = 1  $nq: E501" "y = f()  $ti" \
  "if win:  $pc" "${ra}dead_code)]"; do
  hyg_case 1 src/s.ts "$bad" "[$bad] without a reason"
  assert_contains "$OUT" "suppression without a reason" "[$bad] message"
done
for ok in "// $ed-next-line no-console -- CLI prints to stdout" "// $tsi reason: upstream types are wrong (#12)" \
  "x = 1  $nq: E501 reason: a URL" "if win:  $pc reason: CI runs Linux only" "${ra}dead_code, reason = \"generated\")]"; do
  hyg_case 0 src/s.ts "$ok" "[$ok] with a reason"
done
t_end

t_begin "hygiene: changed check config prints WARN check-config, doesn't fail"
feature_repo hyg-cfg 6
echo '{}' >tsconfig.json && echo 'export default {}' >vitest.config.ts && mkdir -p web && echo '[]' >web/eslint.config.mjs
echo '{}' >.prettierrc
printf '[project]\nname = "x"\n\n[tool.ruff]\nline-length = 100\n' >pyproject.toml
git add tsconfig.json vitest.config.ts web/eslint.config.mjs .prettierrc pyproject.toml && git commit -qm "feat(#6): config"
gate
assert_eq 0 "$RC" "exit code"
for f in tsconfig.json vitest.config.ts web/eslint.config.mjs .prettierrc pyproject.toml; do
  assert_contains "$OUT" "WARN check-config $f" "$f"
done
assert_contains "$(gate_log 6)" "WARN check-config tsconfig.json" "logged"
t_end

t_begin "hygiene: pyproject.toml warns only when a [tool.ruff|pytest|mypy] section changed"
mk_repo hyg-pyproject
printf '[project]\nname = "x"\ndependencies = []\n\n[tool.pytest.ini_options]\naddopts = "-q"\n' >pyproject.toml
git add pyproject.toml && git commit -qm "chore: pyproject"
git checkout -q -b agent/17-dep && tests_commit 17 feature-17 && implement 17 feature-17
perl -pi -e 's/dependencies = \[\]/dependencies = ["httpx"]/' pyproject.toml && git commit -qam "feat(#17): add httpx"
gate
assert_eq 0 "$RC" "exit code"
assert_not_contains "$OUT" "WARN check-config" "a dependency change is not a check-config change"
perl -pi -e 's/addopts = "-q"/addopts = "-q -p no:randomly"/' pyproject.toml && git commit -qam "feat(#17): pytest flags"
gate
assert_contains "$OUT" "WARN check-config pyproject.toml" "a [tool.pytest] change warns"
t_end

t_begin "--demo runs FACTORY_DEMO_CMD with DEMO_MODE=fixtures in a temp worktree at --ref (default: the base)"
feature_repo demo 7
mkdir -p deps && echo real >deps/marker
cat >demo.sh <<'EOS'
echo "demo cwd: $(pwd -P)"
[ -e deps/marker ] && echo "deps: $(cat deps/marker)"
[ "$DEMO_MODE" = fixtures ] || { echo "DEMO_MODE=$DEMO_MODE"; exit 1; }
here=$(pwd -P) && dep=$(cd deps && pwd -P) || { echo "no deps dir"; exit 1; }
case $dep in "$here"/*) ;; *) echo "deps resolve outside the worktree: $dep"; exit 1 ;; esac
sleep 39 &
grep -q feature-7 src/app.txt || { echo "demo path broken"; exit 1; }
EOS
git add demo.sh && git commit -qm "feat(#7): demo smoke test"
cp demo.sh "$TMP/demo.sh" && git checkout -q -b demo-base main && cp "$TMP/demo.sh" demo.sh && git add demo.sh &&
  git commit -qm "chore: demo without the feature" && git checkout -q agent/7-thing
export FACTORY_DEMO_CMD="sh demo.sh" FACTORY_DEP_DIRS=deps FACTORY_BASE=demo-base
export FACTORY_INSTALL_CMD="mkdir -p deps && echo fresh >deps/marker"
FACTORY_TEST_CMD= gate --demo --ref HEAD
assert_eq 0 "$RC" "demo passes at HEAD (no FACTORY_TEST_CMD needed)"
assert_contains "$OUT" "PASS demo" "step line"
assert_last "GATE PASS demo"
assert_contains "$(gate_log demo | tail -n 12)" "deps: fresh" \
  "deps in the main checkout, manifests unchanged → installed in the demo worktree, not symlinked (Turbopack, #101)"
assert_eq real "$(cat deps/marker)" "the main checkout's deps unchanged"
assert_not_contains "$(gate_log demo | tail -n 12)" "demo cwd: $R" "ran outside the checkout"
FACTORY_INSTALL_CMD= FACTORY_DEMO_CMD='[ -L deps ] && echo "deps: linked $(cat deps/marker)"' gate --demo --ref HEAD
assert_contains "$(gate_log demo | tail -n 12)" "deps: linked real" "empty FACTORY_INSTALL_CMD → deps symlinked from the main checkout"
gate --demo
assert_eq 1 "$RC" "default ref is the base, where the feature is missing"
assert_contains "$OUT" "demo path broken" "failing output shown"
assert_last "GATE FAIL demo"
assert_eq 1 "$(worktree_count)" "demo worktree removed"
assert_eq 0 "$(leftovers)" "no temp dirs left"
if pgrep -f 'sleep 39' >/dev/null; then t_fail "a process the demo left running outlived the gate"; pkill -f 'sleep 39'; fi
rm -rf deps
gate --demo --ref HEAD
assert_eq 0 "$RC" "deps missing in the main checkout → installed in the demo worktree"
assert_contains "$(gate_log demo | tail -n 12)" "deps: fresh" "fresh install used"
[ -e deps ] && t_fail "install ran in the main checkout"
FACTORY_DEMO_CMD= gate --demo
assert_eq 0 "$RC" "empty FACTORY_DEMO_CMD"
assert_contains "$OUT" "SKIP demo" "skip line"
gate --demo --ref no-such-ref
assert_eq 2 "$RC" "unknown ref"
gate --ref main
assert_eq 2 "$RC" "--ref without --demo"
unset FACTORY_DEMO_CMD FACTORY_DEP_DIRS FACTORY_BASE FACTORY_INSTALL_CMD
t_end


t_begin "red proof: the same files must then pass at HEAD in the real worktree"
mk_repo red-head
git checkout -q -b agent/14-half
tests_commit 14 "feature-14"
implement 14 "something-else"
gate
assert_eq 1 "$RC" "exit code"
assert_contains "$OUT" "FAIL red-proof" "step line"
assert_contains "$OUT" "fail at HEAD" "says where they fail"
assert_contains "$OUT" "not ok tests/t14.test.txt feature-14" "shows the failing test"
assert_not_contains "$OUT" "test 0s" "full suite not reached"
t_end

# A runner that finds nothing at the tests-first commit: prints <message> and exits <code> there, works at HEAD.
nofind_runner() {
  printf '%s\n' "if grep -q feature-15 src/app.txt; then sh fake-test.sh \"\$@\"; else echo '$1'; exit $2; fi" >"$TMP/nofind.sh"
}

t_begin "red proof: a run that collected no tests is a failure (exit 1), not a proof"
feature_repo red-empty 15
for case in "No test files found, exiting with code 1|1" "No tests found, exiting with code 1|1" \
  "no tests ran in 0.01s|5" "|5" "testing: warning: no tests to run|0"; do
  nofind_runner "${case%|*}" "${case##*|}"
  FACTORY_TEST_FILES_CMD="sh '$TMP/nofind.sh'" gate
  assert_eq 1 "$RC" "[$case] exit code"
  assert_contains "$OUT" "red proof ran no tests" "[$case] message"
done
printf '%s\n' "if grep -q feature-15 src/app.txt; then echo 'no tests ran'; exit 0; else exit 1; fi" >"$TMP/nofind.sh"
FACTORY_TEST_FILES_CMD="sh '$TMP/nofind.sh'" gate
assert_eq 1 "$RC" "a run at HEAD that collected nothing"
assert_contains "$OUT" "red proof ran no tests" "message for the HEAD run"
t_end

t_begin "hygiene: absolute home paths in added lines → exit 1 (AGENTS.md C7)"
up="/Us""ers/alice/projects/app" hp="/ho""me/bob/src" wp='C:\Us''ers\carol\app'
hyg_case 1 src/paths.ts "const root = '$up'" "macOS home path"
assert_contains "$OUT" "src/paths.ts:1: absolute home path committed; use a relative path" "message"
hyg_case 1 docs/setup.md "cd $hp" "Linux home path, in docs too"
hyg_case 1 src/win.ts "const p = '$wp'" "Windows home path"
hyg_case 0 Dockerfile "WORKDIR /home/node/app" "a container user's home is not a leak"
hyg_case 0 src/p.sh 'cd "$HOME/projects" && ls ~/x' "\$HOME and ~ are fine"
t_end

t_begin "stdout shows repo-relative paths, not absolute ones"
cd "$TMP/happy" && git checkout -q agent/7-thing
FACTORY_LINT_CMD='echo "lint error in $PWD/src/app.txt"; exit 1' gate
assert_contains "$OUT" "full log: .git/factory/logs/issue-7/gate.log" "log path relative to the main checkout"
assert_contains "$OUT" "lint error in src/app.txt" "repo root stripped from step output"
assert_not_contains "$OUT" "$TMP" "no absolute paths"
cd "$TMP/vacuous" && git checkout -q agent/3-weak
FACTORY_TEST_FILES_CMD='echo "running in $PWD/tests"; sh fake-test.sh' gate
assert_eq 3 "$RC" "exit code"
assert_contains "$OUT" "running in tests" "red-proof worktree path stripped"
assert_not_contains "$OUT" "factory-redproof" "no temp worktree path"
t_end

t_begin "red proof's git-only checks fail fast: before the lock, install and build"
mk_repo early
git checkout -q -b agent/18-x && implement 18 feature-18
MARKS="$TMP/early.marks"
lockd="$(state_dir)/locks/gate.lock.d"
mkdir -p "$lockd" && echo $$ >"$lockd/pid"   # a live holder: a gate that needed the lock would wait
FACTORY_LOCK_TOOL=mkdir FACTORY_INSTALL_CMD="echo install >>'$MARKS'" FACTORY_DEP_DIRS=deps \
  FACTORY_BUILD_CMD="echo build >>'$MARKS'" gate
assert_eq 4 "$RC" "no tests-first commit → exit 4"
assert_not_contains "$OUT" "waiting for gate lock" "didn't wait for the lock"
[ -e "$MARKS" ] && t_fail "install/build ran before exit 4: $(cat "$MARKS")"
echo stub >src/stub19.txt && git add src/stub19.txt && git commit -qm "test(#19): acceptance tests"
FACTORY_LOCK_TOOL=mkdir FACTORY_BUILD_CMD="echo build >>'$MARKS'" gate --issue 19
assert_eq 3 "$RC" "tests-first commit without test files → exit 3"
assert_contains "$OUT" "no test files" "message"
[ -e "$MARKS" ] && t_fail "build ran before exit 3"
rm -rf "$lockd"
t_end

# ci_gate_step: the Gate step's run script from .github/workflows/ci.yml, run in the current repo.
ci_gate_step() {
  mkdir -p scripts/factory
  ln -sf "$HERE/../gate.sh" scripts/factory/gate.sh
  ln -sf "$HERE/../config.sh" scripts/factory/config.sh
  perl -ne 'if (/^\s+- name: Gate$/) { $in = 1; next } if ($in && /^\s+run: \|$/) { $run = 1; next }
    if ($run) { last if /^\s+env:$/; s/^\s{10}//; print }' "$HERE/../../../.github/workflows/ci.yml" >"$TMP/ci-gate.sh"
  OUT=$(RUNNER_TEMP="$TMP" bash -eo pipefail "$TMP/ci-gate.sh" 2>&1 </dev/null)
  RC=$?
}

t_begin "CI: an unfilled factory.config warns and passes; other config errors still fail"
mk_repo ci-fresh
ci_gate_step
assert_eq 0 "$RC" "fresh template passes"
assert_contains "$OUT" "::warning::factory.config not filled in yet (kickoff step); gate skipped" "warning annotation"
FACTORY_TEST_CMD="sh fake-test.sh" FACTORY_BASE=no-such-branch ci_gate_step
assert_eq 2 "$RC" "a different exit 2 still fails CI"
FACTORY_TEST_CMD="sh fake-test.sh" ci_gate_step
assert_eq 0 "$RC" "a configured, green gate passes"
assert_contains "$OUT" "GATE PASS all" "gate output shown"
t_end

t_summary "gate.test.sh"
