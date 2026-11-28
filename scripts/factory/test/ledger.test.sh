#!/bin/bash
# Seen twice → a check (ledger + rule proposals) and follow-ups → agent-proposal issues.
. "$(dirname "$0")/helpers.sh"

t_start() { t_perm alice write; t_issue 1 "Greet users" ready alice; t_issue 900 "Factory ledger" "" factory-bot; t_q_tests 1; }
t_seed_ledger() { # pr patterns
  local f="$T/gh/comments/900.json"; [ -f "$f" ] || echo '[]' >"$f"
  jq --arg b "<!-- factory:ledger pr=$1 patterns=$2 -->
- \`$2\` PR #$1 \`src/old.js:3\`: an earlier example" --argjson id "$((${#1} + $1))" \
    '. + [{id: $id, created_at: "2026-11-27T10:00:00Z", user: {login: "factory-bot"}, body: $b}]' "$f" >"$f.tmp" && mv "$f.tmp" "$f"
}
t_proposals() { grep -l '"rule-proposal"' "$T"/gh/issues/*.json 2>/dev/null; }

test_complete_review_adds_one_ledger_comment() {
  t_start; t_q_build 1; t_q_review "[$(t_finding r1.1 magic-number src/greet.js recommendation)]"
  t_run run.sh --once; t_eq $? 0 "exit"
  t_contains "$(t_comments 900)" "<!-- factory:ledger pr=$(t_pr_number) patterns=magic-number -->" "ledger comment"
  t_eq "$(t_proposals)" "" "one PR is not a repeat"
}

test_repeats_inside_one_pr_do_not_count() {
  t_start; t_q_build 1
  t_q_review "[$(t_finding r1.1 magic-number src/a.js recommendation),$(t_finding r1.2 magic-number src/b.js recommendation)]"
  t_run run.sh --once
  t_eq "$(t_proposals)" "" "2 findings in 1 PR is not 2 PRs"
  t_eq "$(t_comments 900 | grep -c 'factory:ledger')" 1 "one ledger comment per review"
}

test_pattern_on_two_prs_opens_exactly_one_rule_proposal() {
  t_start; t_seed_ledger 77 magic-number; t_q_build 1
  t_q_review "[$(t_finding r1.1 magic-number src/greet.js recommendation)]"
  t_run run.sh --once; t_eq $? 0 "exit"
  local f; f=$(t_proposals)
  t_eq "$(echo "$f" | grep -c .)" 1 "one proposal"
  t_eq "$(jq -r '[.labels[].name] | sort | join(",")' "$f")" "agent-proposal,rule-proposal" "labels"
  t_contains "$(jq -r .body "$f")" "PR #77" "first example"
  t_contains "$(jq -r .body "$f")" "PR #$(t_pr_number)" "second example"
  t_contains "$(jq -r .body "$f")" "### Acceptance criteria" "issue format"
  t_contains "$(t_comments 900)" "factory:rule-proposed pattern=magic-number" "recorded in the ledger"
  t_contains "$(cat "$T/claude/calls/003.prompt")" "magic-number" "reviewer given known patterns"
}

test_a_slug_is_never_proposed_twice() {
  t_start; t_seed_ledger 77 magic-number; t_seed_ledger 78 magic-number
  jq '. + [{id: 999, created_at: "2026-11-27T11:00:00Z", user: {login: "factory-bot"}, body: "<!-- factory:rule-proposed pattern=magic-number issue=500 -->"}]' \
    "$T/gh/comments/900.json" >"$T/x" && mv "$T/x" "$T/gh/comments/900.json"
  t_q_build 1; t_q_review "[$(t_finding r1.1 magic-number src/greet.js recommendation)]"
  t_run run.sh --once
  t_eq "$(t_proposals)" "" "already proposed"
}

test_follow_ups_become_agent_proposals_linked_from_the_pr() {
  t_start
  t_q_build 1 3.5 sess-A "$(t_build_struct done '[{"title":"Cache greetings","body":"### Outcome\nFaster.\n\n### Acceptance criteria\n- [ ] cached"}]')"
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  local f n; f=$(grep -l '"Cache greetings"' "$T"/gh/issues/*.json); n=$(jq -r .number "$f")
  t_eq "$(jq -r '[.labels[].name] | join(",")' "$f")" agent-proposal "label"
  t_contains "$(jq -r .body "$f")" "Proposed by the factory while working #1" "provenance"
  t_contains "$(jq -r .body "$(ls "$T"/gh/prs/*.json)")" "#$n" "linked from the PR"
}

test_deferred_disposition_becomes_an_agent_proposal() {
  t_start; t_q_build 1
  t_q_review "[$(t_finding r1.1)]"
  t_q_fix 1 "[$(jq -cn '{id: "r1.1", disposition: "deferred", evidence: "out of scope", follow_up: {title: "Handle empty names", body: "### Acceptance criteria\n- [ ] empty"}}')]" 0
  t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  local f n; f=$(grep -l '"Handle empty names"' "$T"/gh/issues/*.json); n=$(jq -r .number "$f" 2>/dev/null)
  [ -n "$n" ] || { t_fail "no follow-up issue"; return; }
  t_contains "$(jq -r .body "$f")" "Proposed by the factory while working #1" "provenance"
  t_contains "$(t_comments "$(t_pr_number)")" "#$n" "linked from the PR"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "merged"
}

t_main
