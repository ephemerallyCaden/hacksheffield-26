#!/bin/bash
# review.sh: one review round from an interactive session, same code path as run.sh (factory_review_round).
. "$(dirname "$0")/helpers.sh"

t_branch_with_pr() { # a feature branch with tests-first + feat commits, and PR #50 for it
  t_perm alice write; t_issue 1 "Greet users" in-review alice
  git checkout -q -b agent/1-greet-users
  mkdir -p tests && echo t >tests/greet.test.js && git add tests/greet.test.js && git commit -qm 'test(#1): acceptance tests'
  echo f >src/greet.js && git add src/greet.js && git commit -qm 'feat(#1): greet'
  jq -n '{number: 50, title: "Greet users", body: "Closes #1", headRefName: "agent/1-greet-users", state: "OPEN"}' >"$T/gh/prs/50.json"
}

test_clean_review_exits_0_and_posts_the_marker_first() {
  t_branch_with_pr; t_q_review '[]'
  t_run review.sh --pr 50; t_eq $? 0 "clean → 0"
  t_out_contains "REVIEW CLEAN round 1"
  t_contains "$(t_gh_writes | head -n 1)" "pr comment 50 <!-- factory:review round=1 head=$(git rev-parse HEAD) status=complete" "marker comment is the first write"
  t_contains "$(cat "$T/claude/calls/001.prompt")" "git diff $(git merge-base origin/main HEAD)..$(git rev-parse HEAD)" "round 1 reviews the whole PR"
  t_eq "$(t_call_arg 1 --tools)" "Read,Grep,Glob,Bash" "same reviewer call as run.sh"
}

test_incomplete_review_exits_3() {
  t_branch_with_pr
  t_q review "echo '$(t_envelope '{"head":"0000000","complete":true,"criteria":[],"findings":[]}' 0.2 rev)'"
  t_run review.sh --pr 50; t_eq $? 3 "incomplete → 3"
  t_contains "$(t_comments 50)" "status=incomplete" "incomplete marker"
}

test_findings_exit_1_and_the_next_round_reviews_the_delta() {
  t_branch_with_pr; t_q_review "[$(t_finding r1.1)]"
  t_run review.sh --pr 50; t_eq $? 1 "findings → 1"
  local r1; r1=$(git rev-parse HEAD)
  echo g >>src/greet.js && git add src/greet.js && git commit -qm 'fix(#1): empty input'
  t_q_review '[]'
  t_run review.sh --pr 50 --json; t_eq $? 0 "round 2 clean"
  t_contains "$(cat "$T/claude/calls/002.prompt")" "git diff $r1..$(git rev-parse HEAD)" "round 2 = last reviewed head..HEAD"
  t_contains "$(cat "$T/claude/calls/002.prompt")" '"id":"r1.1"' "earlier findings passed as PRIOR"
  t_contains "$(t_comments 50 | tail -n 20)" "factory:review round=2" "round = 1 + existing markers"
  grep -q '"complete": true' "$T/out" || t_fail "--json prints the raw result"
}

test_local_review_with_a_range_posts_nothing() {
  t_branch_with_pr; t_q_review '[]'
  t_run review.sh --range "$(git merge-base origin/main HEAD)..HEAD" --issue 1; t_eq $? 0 "clean"
  t_eq "$(t_gh_writes)" "" "nothing posted without a PR"
}

t_main
