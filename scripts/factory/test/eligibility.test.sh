#!/bin/bash
# Eligibility (docs/factory.md → Eligibility) through `run.sh --dry-run` and the real pick.
. "$(dirname "$0")/helpers.sh"

t_line() { grep -E "^#$1 " "$T/out" | head -n 1; }

test_dry_run_reports_every_filter_with_zero_writes_and_no_claude_calls() {
  t_perm alice write; t_perm bob read; t_perm mallory triage; t_perm mo maintain
  t_issue 1 "Greet users" ready,P1 alice
  t_issue 2 "From a stranger" ready bob
  t_issue 3 "Labelled by a stranger" ready alice mallory
  t_issue 4 "No criteria" ready alice alice "$(printf '### Outcome\nSomething.\n')"
  t_issue 5 "Blocked" ready alice alice "$(t_body '- [ ] x works' '#6')"
  t_issue 6 "Blocker (open)" "" alice
  t_issue 7 "Unblocked" ready alice alice "$(t_body '- [ ] x works' '#8')"
  t_issue 8 "Blocker (closed)" "" alice alice "$(t_body)" CLOSED
  t_issue 9 "Already claimed" ready,in-progress alice
  t_issue 10 "Someone else's" ready alice
  jq '.assignees = [{login: "carol"}]' "$T/gh/issues/10.json" >"$T/x" && mv "$T/x" "$T/gh/issues/10.json"
  t_issue 11 "Stuck" ready,needs-human alice
  t_issue 12 "By a maintainer" ready mo
  t_run run.sh --dry-run; t_eq $? 0 "dry-run exit"
  t_contains "$(t_line 1)" "ELIGIBLE" "#1"
  t_contains "$(t_line 2)" "SKIP untrusted author bob (read)" "#2"
  t_contains "$(t_line 3)" "SKIP untrusted labeller mallory (triage)" "#3"
  t_contains "$(t_line 4)" "NEEDS-HUMAN" "#4"; t_contains "$(t_line 4)" "add acceptance criteria" "#4 action"
  t_contains "$(t_line 5)" "SKIP blocked by open #6" "#5"
  t_contains "$(t_line 7)" "ELIGIBLE" "#7 (blocker closed)"
  t_contains "$(t_line 9)" "SKIP labelled in-progress" "#9"
  t_contains "$(t_line 10)" "SKIP assigned to carol" "#10"
  t_contains "$(t_line 11)" "SKIP labelled needs-human" "#11"
  t_contains "$(t_line 12)" "ELIGIBLE" "#12 maintain is trusted"
  t_out_contains "next: #1"
  t_out_contains "would claim #1"
  t_eq "$(t_gh_writes)" "" "no GitHub writes"
  t_eq "$(t_calls)" 0 "no claude calls"
}

test_pick_order_is_priority_then_oldest() {
  t_perm alice admin
  t_issue 30 "No priority (oldest)" ready alice
  t_issue 31 "P1" ready,P1 alice
  t_issue 32 "P0 older" ready,P0 alice
  t_issue 33 "P0 newer" ready,P0 alice
  t_issue 34 "P2" ready,P2 alice
  t_run run.sh --dry-run
  t_out_contains "next: #32"
  t_eq "$(grep -E '^#[0-9]+ ' "$T/out" | awk '{print $1}' | tr '\n' ' ')" "#32 #33 #31 #34 #30 " "evaluation order"
  t_run run.sh --dry-run --issue 33
  t_eq "$(grep -cE '^#[0-9]+ ' "$T/out")" 1 "--issue limits to one"
  t_out_contains "next: #33"
}

test_permission_lookup_failure_is_untrusted() {
  t_perm alice error
  t_issue 1 "Greet" ready alice
  t_run run.sh --dry-run
  t_contains "$(t_line 1)" "SKIP untrusted author alice" "API error fails closed"
}

test_red_base_ci_stops_the_line_except_p0() {
  t_perm alice write
  t_issue 40 "Feature" ready,P1 alice
  t_issue 41 "Fix main" ready,P0 alice
  t_ci_red
  t_run run.sh --dry-run
  t_contains "$(t_line 40)" "SKIP stop the line" "P1 blocked while base is red"
  t_contains "$(t_line 41)" "ELIGIBLE" "P0 still eligible"
  t_runs '[{"status":"in_progress","conclusion":"","headSha":"b","workflowName":"CI","databaseId":9,"createdAt":"2026-11-28T10:00:00Z"},
           {"status":"completed","conclusion":"success","headSha":"a","workflowName":"CI","databaseId":8,"createdAt":"2026-11-28T09:00:00Z"}]'
  t_run run.sh --dry-run
  t_contains "$(t_line 40)" "ELIGIBLE" "latest completed run green"
}

test_open_demo_broken_issue_stops_the_line() {
  t_perm alice write
  t_issue 40 "Feature" ready,P1 alice
  t_issue 41 "Fix main" ready,P0 alice
  t_issue 50 "Demo broken on main" demo-broken,P0 factory-bot
  t_run run.sh --dry-run
  t_contains "$(t_line 40)" "SKIP stop the line" "demo-broken blocks non-P0"
  t_contains "$(t_line 41)" "ELIGIBLE" "P0 still eligible"
}

test_missing_criteria_gets_comment_then_needs_human_without_claude() {
  t_perm alice write
  t_issue 4 "No criteria" ready alice alice "$(printf '### Outcome\nSomething.\n')"
  t_run run.sh --once; t_eq $? 0 "exit"
  t_contains "$(t_comments 4)" "add acceptance criteria" "comment"
  t_contains "$(t_labels 4)" "needs-human" "label"
  t_eq "$(t_gh_writes | head -n 1 | cut -c1-16)" "issue comment 4 " "comment before label change"
  t_eq "$(t_calls)" 0 "no claude calls"
}

test_dead_gh_auth_claims_nothing() {
  t_perm alice write
  t_issue 1 "Greet" ready alice
  : >"$T/gh/auth-fail"
  t_run run.sh --once; t_eq $? 5 "auth not live → exit 5"
  t_out_contains "gh auth"
  t_eq "$(t_gh_writes)" "" "no writes"
}

test_factory_mode_stop_claims_nothing() {
  t_perm alice write
  t_issue 1 "Greet" ready alice
  t_var FACTORY_MODE stop
  t_run run.sh --once; t_eq $? 0 "exit"
  t_out_contains "FACTORY_MODE=stop"
  t_eq "$(t_gh_writes)" "" "no writes"
  t_eq "$(t_calls)" 0 "no claude calls"
}

t_main
