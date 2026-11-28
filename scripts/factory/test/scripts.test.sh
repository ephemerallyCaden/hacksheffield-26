#!/bin/bash
# status.sh, setup.sh, release.sh and run.sh usage.
. "$(dirname "$0")/helpers.sh"

t_ago() { perl -MPOSIX -e 'print strftime("%Y-%m-%dT%H:%M:%SZ", gmtime(time - $ARGV[0]))' "$1"; }
t_comment() { # issue body [created_at]
  local f="$T/gh/comments/$1.json"; [ -f "$f" ] || echo '[]' >"$f"
  jq --arg b "$2" --arg at "${3:-$(t_ago 60)}" --argjson id "$((RANDOM + 1000))" \
    '. + [{id: $id, created_at: $at, user: {login: "factory-bot"}, body: $b}]' "$f" >"$f.tmp" && mv "$f.tmp" "$f"
}

test_status_shows_the_board_mode_ci_and_cost() {
  t_issue 1 "Ready one" ready,P1 alice
  t_issue 2 "Being built" in-progress alice; t_comment 2 "<!-- factory:claim worker=bot-a1b2 branch=agent/2-b -->" "$(t_ago 720)"
  t_issue 3 "Under review" in-review alice
  jq -n '{number: 20, title: "Under review", body: "Closes #3", headRefName: "agent/3-under-review", state: "OPEN"}' >"$T/gh/prs/20.json"
  t_comment 20 "<!-- factory:review round=1 head=a status=complete action_required=1 recommendations=0 -->"
  t_comment 20 "<!-- factory:review round=2 head=b status=complete action_required=0 recommendations=0 -->"
  t_issue 4 "Stuck" needs-human alice; t_comment 4 "<!-- factory:needs-human worker=w -->
**Needs a human:** the gate failed 3 times (tests)."
  jq -n --arg at "$(t_ago 100)" '{number: 21, title: "Shipped thing", body: "Closes #9", headRefName: "agent/9-s", state: "MERGED", mergedAt: $at}' >"$T/gh/prs/21.json"
  jq -n --arg at "$(t_ago 50)" '{number: 22, title: "Revert \"Shipped thing\"", body: "", headRefName: "revert-21", state: "MERGED", mergedAt: $at}' >"$T/gh/prs/22.json"
  t_var FACTORY_MODE freeze; t_ci_red
  mkdir -p .git/factory
  printf '%s\t2\ttests\ts\t1.0000\t1.0000\n%s\t2\tbuild\ts\t2.5000\t3.5000\n' "$(date +%s)" "$(date +%s)" >.git/factory/costs.tsv
  now=$(date +%s)
  printf '%s\t9\tclaimed\n%s\t9\tmerged\n%s\t4\tclaimed\n%s\t4\tneeds-human\n' $((now - 120)) "$now" $((now - 60)) "$now" >.git/factory/outcomes.tsv
  (git commit -q --allow-empty -m 'Revert "Shipped thing"' && git push -q origin main)
  t_run status.sh; t_eq $? 0 "exit"
  t_out_contains "FACTORY_MODE: freeze"
  t_out_contains "base CI (main): red"
  t_out_contains "#1 [P1] Ready one"
  t_out_contains "#2 Being built — bot-a1b2, 12m"
  t_out_contains "#3 Under review — PR #20, round 2"
  t_out_contains "#4 Stuck — the gate failed 3 times (tests)."
  t_out_contains "PR #21 Shipped thing"
  t_out_contains "Reverts on main today: 1"
  t_out_contains "Needs-human rate: 1/2 claimed"
  t_out_contains "Median claim → merge: 2 min"
  t_out_contains "Cost (this machine): \$3.50"
}

test_setup_is_idempotent_and_creates_labels_and_the_ledger() {
  t_run setup.sh; t_eq $? 0 "first run"; [ "$T_FAILED" = 0 ] || cat "$T/out"
  t_run setup.sh; t_eq $? 0 "second run"
  local l
  for l in ready in-progress in-review needs-human agent-proposal rule-proposal P0 P1 P2 no-tests demo-broken; do
    [ -f "$T/gh/labels/$l" ] || t_fail "label $l"
  done
  t_contains "$(cat "$T/gh/log")" "--color" "labels have colours"
  t_contains "$(cat "$T/gh/log")" "--force" "label create is idempotent"
  t_eq "$(grep -l '"Factory ledger"' "$T"/gh/issues/*.json | grep -c .)" 1 "one ledger issue"
}

test_setup_preflight_says_how_to_fix_each_problem() {
  : >"$T/gh/auth-fail"
  FACTORY_TEST_CMD=; export FACTORY_TEST_CMD
  t_run setup.sh; [ $? = 0 ] && t_fail "preflight should fail"
  t_out_contains "gh auth login"
  t_out_contains "FACTORY_TEST_CMD"
}

test_release_unclaims_by_hand() {
  t_issue 2 "Claimed" in-progress alice
  jq '.assignees = [{login: "factory-bot"}]' "$T/gh/issues/2.json" >"$T/x" && mv "$T/x" "$T/gh/issues/2.json"
  t_run release.sh 2; t_eq $? 0 "exit"
  t_eq "$(t_labels 2)" ready "in-progress → ready"
  t_eq "$(jq -r '.assignees | length' "$T/gh/issues/2.json")" 0 "unassigned"
  t_contains "$(t_comments 2 | head -n 1)" "<!-- factory:release" "release marker"
  t_run release.sh; t_eq $? 2 "usage error without N"
}

test_run_rejects_unknown_arguments_and_bad_allow_rules() {
  t_run run.sh --bogus; t_eq $? 2 "usage"
  FACTORY_AGENT_ALLOW='Bash(npm *)'; export FACTORY_AGENT_ALLOW
  t_issue 1 "Greet" ready alice; t_perm alice write
  t_run run.sh --once; t_eq $? 2 "config error"
  t_out_contains "FACTORY_AGENT_ALLOW"
  t_eq "$(t_gh_writes)" "" "nothing claimed"
}

t_main
