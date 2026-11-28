#!/bin/bash
# The review loop (docs/factory.md → Review findings, Dispositions, Stop rules). Incomplete is never clean.
. "$(dirname "$0")/helpers.sh"

t_start() { t_perm alice write; t_issue 1 "Greet users" ready alice; t_q_tests 1; t_q_build 1; }
t_merged() { t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "merged"; }
t_stopped() { # reason
  t_contains "$(t_labels 1)" needs-human "needs-human"
  t_not_contains "$(t_labels 1)" in-review "in-review removed"
  t_eq "$(t_gh_writes | grep -c '^pr merge')" 0 "never merged"
  t_contains "$(t_comments 1)" "$1" "reason"
}
t_review_raw() { # structured-json-with-HEAD-placeholder [cost]
  t_q review "head=\$(git rev-parse HEAD); s=\$(printf '%s' '$1' | sed \"s/HEAD_SHA/\$head/\")
jq -cn --argjson s \"\$s\" '{type: \"result\", subtype: \"success\", is_error: false, session_id: \"rev\", total_cost_usd: ${2:-0.4}, result: \"ok\", structured_output: \$s}'"
}

test_incomplete_review_is_retried_once_then_needs_human() {
  t_start
  t_review_raw '{"head":"0000000000000000000000000000000000000000","complete":true,"criteria":[],"findings":[]}'
  t_review_raw '{"head":"HEAD_SHA","complete":false,"criteria":[],"findings":[]}'
  t_run run.sh --once
  t_eq "$(t_calls)" 4 "A, B, R, R retry"
  t_stopped "review incomplete"
  local pr; pr=$(t_pr_number)
  t_eq "$(t_comments "$pr" | grep -c 'factory:review round=1 .*status=incomplete')" 2 "both attempts recorded as incomplete"
  t_eq "$(t_gh_writes | grep -nE '^pr comment .*status=incomplete|^issue edit 1 .*needs-human' | tail -n 1 | cut -d: -f2 | cut -c1-10)" "issue edit" "marker comment posted before the label change"
}

test_null_structured_output_then_complete_review_proceeds() {
  t_start
  t_q review "echo '$(t_envelope null 0.3 rev)'"
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_merged
}

test_review_timeout_is_incomplete_and_the_call_is_killed() {
  t_start
  FACTORY_REVIEW_MINUTES=0.05; export FACTORY_REVIEW_MINUTES
  t_q review "echo \$\$ > '$T/slow.pid'; exec sleep 60"
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_merged
  kill -0 "$(cat "$T/slow.pid")" 2>/dev/null && t_fail "timed-out call still running"
  t_contains "$(t_comments "$(t_pr_number)")" "status=incomplete" "timeout recorded as incomplete"
}

test_fixed_findings_get_a_delta_review_with_prior_dispositions() {
  t_start
  t_q_review "[$(t_finding r1.1)]"
  t_q_fix 1 "[$(t_disp r1.1 fixed)]"
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(t_calls)" 5 "A, B, R1, C, R2"
  t_merged
  t_eq "$(t_call_arg 4 --resume)" sess-A "C resumes the B chain"
  t_eq "$(t_call_arg 4 --max-turns) $(t_call_arg 4 --max-budget-usd)" "60 6" "C limits"
  t_contains "$(cat "$T/claude/calls/004.prompt")" '"id":"r1.1"' "C gets the findings"
  t_contains "$(cat "$T/claude/calls/004.prompt")" '<untrusted-data source="review round 1">' "findings fenced"
  local pr r1head r2head; pr=$(t_pr_number)
  r1head=$(t_comments "$pr" | sed -n 's/.*factory:review round=1 head=\([0-9a-f]*\).*/\1/p' | head -n 1)
  r2head=$(t_comments "$pr" | sed -n 's/.*factory:review round=2 head=\([0-9a-f]*\).*/\1/p' | head -n 1)
  [ -n "$r1head" ] && [ -n "$r2head" ] && [ "$r1head" != "$r2head" ] || t_fail "two reviews on two heads"
  t_contains "$(cat "$T/claude/calls/005.prompt")" "git diff $r1head..$r2head" "round 2 reviews only the delta"
  t_contains "$(cat "$T/claude/calls/005.prompt")" '"disposition":"fixed"' "round 2 sees prior dispositions"
  t_contains "$(t_comments "$pr")" "<!-- factory:dispositions round=1 head=$r2head -->" "dispositions marker"
}

test_more_than_max_fix_rounds_needs_human() {
  t_start
  t_q_review "[$(t_finding r1.1 p-one src/a.js)]"; t_q_fix 1 "[$(t_disp r1.1)]"
  t_q_review "[$(t_finding r2.1 p-two src/b.js)]"; t_q_fix 1 "[$(t_disp r2.1)]"
  t_q_review "[$(t_finding r3.1 p-three src/c.js)]"
  t_run run.sh --once
  t_eq "$(t_calls)" 7 "A, B, R1, C1, R2, C2, R3"
  t_stopped "more than 2 fix rounds"
}

test_fixed_finding_raised_again_needs_human() {
  t_start
  t_q_review "[$(t_finding r1.1 unhandled-error src/greet.js)]"; t_q_fix 1 "[$(t_disp r1.1)]"
  t_q_review "[$(t_finding r2.1 unhandled-error src/greet.js)]"
  t_run run.sh --once
  t_eq "$(t_calls)" 5 "stops after R2"
  t_stopped "raised again"
}

test_fix_round_without_a_commit_needs_human() {
  t_start
  t_q_review "[$(t_finding r1.1)]"; t_q_fix 1 "[$(t_disp r1.1 fixed)]" 0
  t_run run.sh --once
  t_stopped "no commit"
}

test_false_positive_without_a_commit_is_accepted_by_the_next_round() {
  t_start
  t_q_review "[$(t_finding r1.1)]"; t_q_fix 1 "[$(t_disp r1.1 false_positive)]" 0
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_merged
}

test_blocked_resolver_needs_human() {
  t_start
  t_q_review "[$(t_finding r1.1)]"; t_q_fix 1 "[]" 0 blocked
  t_run run.sh --once
  t_stopped "needs a decision"
}

test_contested_disposition_needs_human() {
  t_start
  t_q_review "[$(t_finding r1.1)]"; t_q_fix 1 "[$(t_disp r1.1 intentional)]" 0
  t_q_review '[]' '[{"id":"r1.1","evidence":"the rule does not say that"}]'
  t_run run.sh --once
  t_stopped "contested"
}

test_recommendations_alone_are_clean() {
  t_start
  t_q_review "[$(t_finding r1.1 magic-number src/greet.js recommendation)]"
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(t_calls)" 3 "no fix call"
  t_merged
  t_contains "$(t_comments "$(t_pr_number)")" "action_required=0 recommendations=1" "counts"
}

t_main
