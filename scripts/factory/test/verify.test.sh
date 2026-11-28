#!/bin/bash
# Runner verification after B/C (never trust a self-report): commits, tests-first commit, protected paths,
# history, scratch files, the runner's own gate and gate-fix calls.
. "$(dirname "$0")/helpers.sh"

t_ok() { t_perm alice write; t_issue 1 "Greet users" ready alice; }
t_build_script() { # shell-before-commit → a B call that runs it, then reports done
  t_q build "$1
echo '$(t_envelope "$(t_build_struct)" 3.5 sess-A)'"
}
t_not_pushed() { git --git-dir="$T/origin.git" rev-parse -q --verify refs/heads/agent/1-greet-users >/dev/null && t_fail "branch was pushed"; t_eq "$(t_pr_number)" "" "no PR"; }

test_protected_path_change_is_rejected() {
  t_ok; t_q_tests 1
  t_build_script "mkdir -p .github/workflows && echo x > .github/workflows/ci.yml && echo y > src/greet.js && git add .github/workflows/ci.yml src/greet.js && git commit -qm 'feat(#1): greet'"
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" ".github/workflows/ci.yml" "names the protected path"
  t_not_pushed
}

test_missing_tests_first_commit_is_rejected() {
  t_ok
  t_q tests "echo '$(t_envelope "$(t_build_struct)" 1.0 sess-A)'"
  t_q_build 1
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "test(#1): acceptance tests" "explains the missing commit"
  t_not_pushed
}

test_tests_commit_without_test_files_is_rejected() {
  t_ok
  t_q tests "echo 'x' > src/greet.js && git add src/greet.js && git commit -qm 'test(#1): acceptance tests'
echo '$(t_envelope "$(t_build_struct)" 1.0 sess-A)'"
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "no test files" "explains"
  t_eq "$(t_calls)" 1 "B never ran"
}

test_build_without_a_new_commit_is_rejected() {
  t_ok; t_q_tests 1; t_build_script ":"
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "no new commit" "explains"
  t_not_pushed
}

test_untracked_scratch_files_are_removed_but_ignored_files_kept() {
  t_ok; t_q_tests 1
  t_build_script "echo junk > scratch.txt && mkdir -p node_modules && echo dep > node_modules/dep.js && echo 'export function greet() {}' > src/greet.js && git add src/greet.js && git commit -qm 'feat(#1): greet'"
  t_q_review '[]'
  echo 'git status --porcelain --untracked-files=all > "$FAKE_GATE_DIR/status"; ls node_modules > "$FAKE_GATE_DIR/deps" 2>&1' >"$T/gate/during"
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(head -n 1 "$T/gate/status")" "" "tree clean when the runner's gate ran"
  t_eq "$(head -n 1 "$T/gate/deps")" "dep.js" "ignored dependency dirs left alone (no git clean -x)"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "still merged"
}

test_head_moving_during_the_gate_is_rejected() {
  t_ok; t_q_tests 1; t_q_build 1
  echo 'echo more >> src/greet.js && git add src/greet.js && git commit -qm sneaky' >"$T/gate/during"
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "HEAD changed during the gate" "explains"
  t_not_pushed
}

test_gate_failure_gets_one_gate_fix_call() {
  t_ok; t_q_tests 1; t_q_build 1
  printf '1\n0\n' >"$T/gate/codes"
  t_build_script "echo '// fixed' >> src/greet.js && git add src/greet.js && git commit -qm 'fix(#1): gate'"
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(t_calls)" 4 "A, B, gate-fix, R"
  t_eq "$(t_call_arg 3 --resume)" sess-A "gate-fix resumes the build chain"
  t_contains "$(cat "$T/claude/calls/003.prompt")" '<untrusted-data source="gate output">' "gate output fenced"
  t_contains "$(cat "$T/claude/calls/003.prompt")" "GATE FAIL tests" "gate output included"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "merged after the fix"
}

test_gate_config_error_stops_the_worker_and_releases_the_issue() {
  t_ok; t_q_tests 1; t_q_build 1
  echo 2 >"$T/gate/codes"
  t_run run.sh --once; t_eq $? 2 "worker stops with exit 2"
  t_eq "$(t_calls)" 2 "no gate-fix call for a config error"
  t_eq "$(t_labels 1)" ready "released, not blamed on the issue"
  t_contains "$(t_comments 1)" "exit 2" "explains"
}

test_rewriting_pushed_history_is_rejected() {
  t_ok; t_q_tests 1; t_q_build 1
  t_q_review "[$(t_finding r1.1)]"
  local s; s=$(jq -cn --argjson d "[$(t_disp r1.1)]" '{status: "done", dispositions: $d}')
  t_q fix "git reset -q --hard HEAD~1 && echo other > src/greet.js && git add src/greet.js && git commit -qm 'fix(#1): rewrite'
echo '$(t_envelope "$s" 5.0 sess-A)'"
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "rewrote pushed history" "explains"
}

t_main
