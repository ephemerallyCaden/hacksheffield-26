#!/bin/bash
# Merge stage (docs/factory.md → The loop: merge, demo; Control): mode, auto-merge, base CI, base updates, conflicts.
. "$(dirname "$0")/helpers.sh"

t_start() { t_perm alice write; t_issue 1 "Greet users" ready alice; t_q_tests 1; }
t_held() { # reason
  t_eq "$(t_gh_writes | grep -c '^pr merge')" 0 "not merged"
  t_contains "$(t_labels 1)" in-review "label stays in-review"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" OPEN "issue open"
  t_contains "$(t_comments "$(t_pr_number)")" "$1" "PR comment says why"
}
t_base_change_during_gate() { # file content → the runner's first gate run sees a teammate's commit land on origin/main
  cat >"$T/gate/during" <<EOF
rm -f "\$FAKE_GATE_DIR/during"
(git clone -q "$T/origin.git" "$T/other" && cd "$T/other" && mkdir -p "\$(dirname "$1")" && echo '$2' > "$1" && git add "$1" && git commit -qm "base: $1" && git push -q origin main) >/dev/null 2>&1
EOF
}

test_freeze_builds_and_reviews_but_leaves_the_pr_open() {
  t_start; t_q_build 1; t_q_review '[]'
  t_var FACTORY_MODE freeze
  t_run run.sh --once; t_eq $? 0 "exit"
  t_held "FACTORY_MODE=freeze"
}

test_mode_switched_to_freeze_during_review_is_honoured_at_merge() {
  t_start; t_q_build 1
  t_q_review '[]'
  local f; f="$T/claude/queue/$(printf '%03d' "$T_QN")-review"
  { echo "printf freeze > '$T/gh/vars/FACTORY_MODE'"; cat "$f"; } >"$f.tmp" && mv "$f.tmp" "$f"
  t_run run.sh --once
  t_held "FACTORY_MODE=freeze"
}

test_auto_merge_off_leaves_the_pr_for_a_human() {
  t_start; t_q_build 1; t_q_review '[]'
  FACTORY_AUTO_MERGE=0; export FACTORY_AUTO_MERGE
  t_run run.sh --once
  t_held "FACTORY_AUTO_MERGE=0"
}

test_auto_merge_needs_a_test_and_a_lint_or_typecheck_command() {
  t_start; t_q_build 1; t_q_review '[]'
  FACTORY_LINT_CMD=; FACTORY_TYPECHECK_CMD=; export FACTORY_LINT_CMD FACTORY_TYPECHECK_CMD
  t_run run.sh --once
  t_held "FACTORY_LINT_CMD"
}

test_red_base_ci_at_merge_time_needs_human() {
  t_start; t_q_build 1
  t_q review "echo '[{\"status\":\"completed\",\"conclusion\":\"failure\",\"headSha\":\"x\",\"workflowName\":\"CI\",\"databaseId\":3,\"createdAt\":\"2026-11-28T09:00:00Z\"}]' > '$T/gh/runs.json'
head=\$(git rev-parse HEAD); jq -cn --arg h \"\$head\" '{type:\"result\",subtype:\"success\",is_error:false,session_id:\"r\",total_cost_usd:0.4,result:\"ok\",structured_output:{head:\$h,complete:true,criteria:[],findings:[]}}'"
  t_run run.sh --once
  t_eq "$(t_gh_writes | grep -c '^pr merge')" 0 "not merged"
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "CI" "explains"
}

test_base_moved_runner_merges_base_reruns_gate_and_merges_new_head() {
  t_start; t_q_build 1; t_q_review '[]'
  t_base_change_during_gate README.md readme
  t_run run.sh --once; t_eq $? 0 "exit"
  local pr sha; pr=$(t_pr_number); sha=$(jq -r .mergedSha "$T/gh/prs/$pr.json")
  t_eq "$(git --git-dir="$T/origin.git" rev-parse "refs/heads/agent/1-greet-users")" "$sha" "merged the pushed head"
  git --git-dir="$T/origin.git" merge-base --is-ancestor "$(git --git-dir="$T/origin.git" rev-parse main)" "$sha" || t_fail "merged head contains latest base"
  t_eq "$(grep -c -- '--issue 1 head=' "$T/gate/log")" 2 "gate re-run after the base update"
  t_eq "$(t_calls)" 3 "no extra agent call or review for a clean base update"
}

test_conflict_goes_to_a_conflict_call_then_one_more_review_round() {
  t_start; t_q_build 1
  t_base_change_during_gate src/greet.js 'export function greet() { return "hello" }'
  t_q_review '[]'
  t_q conflict "echo 'export function greet() { return \"hi\" }' > src/greet.js && git add src/greet.js && git commit -q --no-edit
echo '$(t_envelope "$(t_build_struct)" 6.0 sess-A)'"
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(t_calls)" 5 "A, B, R1, conflict, R2"
  t_contains "$(cat "$T/claude/calls/004.prompt")" "src/greet.js" "conflict files listed"
  t_eq "$(t_call_arg 4 --resume)" sess-A "conflict call resumes the chain"
  local pr r1; pr=$(t_pr_number)
  r1=$(t_comments "$pr" | sed -n 's/.*factory:review round=1 head=\([0-9a-f]*\).*/\1/p' | head -n 1)
  t_contains "$(cat "$T/claude/calls/005.prompt")" "git diff $r1.." "extra round reviews only the delta"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "merged"
}

test_failed_merge_needs_human() {
  t_start; t_q_build 1; t_q_review '[]'
  : >"$T/gh/fail-merge"
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "merge failed" "explains"
}

test_failed_demo_check_files_a_demo_broken_p0_issue() {
  t_start; t_q_build 1; t_q_review '[]'
  echo 1 >"$T/gate/demo-code"
  t_run run.sh --once; t_eq $? 0 "exit"
  local f; f=$(grep -l '"demo-broken"' "$T"/gh/issues/*.json | head -n 1)
  [ -n "$f" ] || { t_fail "no demo-broken issue"; return; }
  t_eq "$(jq -r '[.labels[].name] | sort | join(",")' "$f")" "P0,demo-broken,ready" "labels"
  t_contains "$(jq -r .body "$f")" "### Acceptance criteria" "issue format"
}

t_main
