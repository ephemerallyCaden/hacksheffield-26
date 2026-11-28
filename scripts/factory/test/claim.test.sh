#!/bin/bash
# Claiming (docs/factory.md → The loop: claim): labels, comment, re-read, race back-off.
. "$(dirname "$0")/helpers.sh"

t_lib() { . scripts/factory/config.sh && . scripts/factory/lib.sh && factory_identity; }
t_other_claim_hook() { # login worker → once, after our label edit, another worker's claim lands first
  cat >"$T/gh/hooks/issue-edit" <<EOF
f="\$FAKE_GH_DIR/comments/\$1.json"; [ -f "\$f" ] || echo '[]' >"\$f"
jq '. + [{id: 1, created_at: "2026-11-28T00:00:00Z", user: {login: "$1"}, body: "<!-- factory:claim worker=$2 branch=agent/\(\$ENV.FAKE_ARG)-x -->\nClaimed."}] | sort_by(.id)' "\$f" >"\$f.tmp" && mv "\$f.tmp" "\$f"
i="\$FAKE_GH_DIR/issues/\$1.json"
jq '.assignees = ([{login: "$1"}] + .assignees | unique_by(.login))' "\$i" >"\$i.tmp" && mv "\$i.tmp" "\$i"
rm -f "\$FAKE_GH_DIR/hooks/issue-edit"
EOF
}

test_claim_assigns_relabels_and_comments_an_anonymous_worker_id() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_lib
  factory_claim 1 agent/1-greet-users || t_fail "claim lost"
  t_eq "$(jq -r '[.assignees[].login] | join(",")' "$T/gh/issues/1.json")" factory-bot "assigned to the worker's gh user"
  t_eq "$(t_labels 1)" "in-progress" "ready → in-progress"
  local c; c=$(t_comments 1 | head -n 1)
  t_contains "$c" "<!-- factory:claim worker=$FACTORY_WORKER_ID branch=agent/1-greet-users -->" "claim marker"
  echo "$FACTORY_WORKER_ID" | grep -qE '^factory-bot-[0-9a-f]{4}$' || t_fail "worker id is <gh login>-<4 hex>: $FACTORY_WORKER_ID"
  t_no_leak "$(t_comments 1)" "$(hostname -s)" "no hostname posted"
  t_contains "$(cat ".git/factory/workers/$FACTORY_WORKER_ID")" "pid=$$" "pid kept in the local worker record"
}

test_hostname_leak_check_matches_whole_words_in_any_case() { # #28: the check above, on a machine named Rand
  t_eq "$(T_FAILED=0; t_no_leak 'worker random-ab12 for brand' Rand >/dev/null; echo "$T_FAILED")" 0 "random and brand aren't a leak"
  t_eq "$(T_FAILED=0; t_no_leak 'claimed on rand: done' Rand >/dev/null; echo "$T_FAILED")" 1 "rand is a leak"
}

test_claim_race_backs_off_and_restores_only_its_own_changes() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_other_claim_hook carol carol-b0b0
  t_lib
  factory_claim 1 agent/1-greet-users && t_fail "should lose the race to the earlier claim"
  t_eq "$(jq -r '[.assignees[].login] | join(",")' "$T/gh/issues/1.json")" carol "our assignment removed, winner's kept"
  t_eq "$(t_labels 1)" "in-progress" "labels left for the winner"
  t_contains "$(t_comments 1)" "factory:claim-withdrawn" "our claim comment withdrawn"
  t_eq "$(t_comments 1 | grep -c 'factory:claim worker=')" 1 "only the winner's claim is live"
}

test_race_with_same_gh_user_keeps_the_shared_assignment() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_other_claim_hook factory-bot factory-bot-b0b0
  t_lib
  factory_claim 1 agent/1-greet-users && t_fail "should lose"
  t_eq "$(jq -r '[.assignees[].login] | join(",")' "$T/gh/issues/1.json")" factory-bot "winner needs the same assignee"
}

test_claims_from_an_earlier_ready_cycle_are_ignored() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  jq -n '[{id: 1, created_at: "2026-10-30T00:00:00Z", user: {login: "carol"}, body: "<!-- factory:claim worker=old-0000 branch=b -->"}]' >"$T/gh/comments/1.json"
  t_lib
  factory_claim 1 agent/1-greet-users || t_fail "a claim before the latest ready label is stale"
}

test_recheck_right_before_claim_skips_an_issue_claimed_meanwhile() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  cat >"$T/gh/hooks/issue-view" <<'EOF'
i="$FAKE_GH_DIR/issues/$1.json"
jq '.labels += [{name: "in-progress"}]' "$i" >"$i.tmp" && mv "$i.tmp" "$i"; rm -f "$FAKE_GH_DIR/hooks/issue-view"
EOF
  t_run run.sh --once; t_eq $? 0 "exit"
  t_out_contains "#1 SKIP labelled in-progress"
  t_eq "$(t_gh_writes)" "" "nothing claimed"
  t_eq "$(t_calls)" 0 "no claude calls"
}

t_main
