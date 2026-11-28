#!/bin/bash
# Entire integration (docs/factory.md → Entire): everything through scripts/factory/entire.sh; absent or off = no-op.
. "$(dirname "$0")/helpers.sh"

t_fake_entire() { # writes a fake entire.sh into the work tree's factory dir (calls logged to $T/entire.log)
  cat >"$T/work/scripts/factory/entire.sh" <<'EOF'
#!/bin/bash
echo "$*" >>"$FAKE_ENTIRE_LOG"
case $1 in
  available) exit 0 ;;
  claude-hooks) echo '{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"entire hooks claude-code stop"}]}]}}' ;;
  allow-rules) printf '%s\n' 'Bash(entire graph *)' 'Bash(entire why *)' 'Bash(npm *)' ;;
  pr-links) echo "- checkpoint \`ck-123\` ($2..$3)" ;;
  salvage-note) echo "Resume the agent's session on \`$2\`: \`entire resume ck-123\`" ;;
  env) echo "ENTIRE_TELEMETRY_OPTOUT=1" ;;
  prepare-worktree|preflight) exit 0 ;;
  attach-review) exit 0 ;;
  tripwire) exit "$(cat "$FAKE_ENTIRE_TRIP" 2>/dev/null || echo 0)" ;;
esac
EOF
  chmod +x "$T/work/scripts/factory/entire.sh"
  export FAKE_ENTIRE_LOG="$T/entire.log" FAKE_ENTIRE_TRIP="$T/entire.trip"
}
t_start() { t_perm alice write; t_issue 1 "Greet users" ready alice; }

test_entire_hooks_rules_links_and_review_attachment() {
  t_start; t_fake_entire; t_q_tests 1; t_q_build 1; t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  local i s
  for i in 1 2; do
    s=$(t_call_arg $i --settings)
    t_eq "$(jq -r '.hooks.Stop[0].hooks[0].command' "$s")" "entire hooks claude-code stop" "call $i gets Entire's hooks"
  done
  t_eq "$(jq -r '.hooks // "none"' "$(t_call_arg 3 --settings)")" none "the reviewer stays fresh: no hooks"
  for i in 1 2 3; do
    s=$(t_call_arg $i --settings)
    t_eq "$(jq '[.permissions.allow[] | select(. == "Bash(entire graph *)")] | length' "$s")" 1 "call $i may run entire graph"
    t_eq "$(jq '[.permissions.allow[] | select(. == "Bash(npm *)")] | length' "$s")" 0 "call $i: unsafe rule from entire.sh dropped"
  done
  local pr; pr=$(t_pr_number)
  t_contains "$(jq -r .body "$T/gh/prs/$pr.json")" "checkpoint \`ck-123\`" "PR body lists checkpoints"
  t_contains "$(t_comments "$pr" | grep -A 6 'factory:summary')" "ck-123" "summary lists checkpoints"
  t_contains "$(cat "$T/entire.log")" "attach-review rev-" "review session attached afterwards"
  local head; head=$(git --git-dir="$T/origin.git" rev-parse refs/heads/agent/1-greet-users)
  t_contains "$(cat "$T/entire.log")" "attach-review rev-${head:0:7} $head" "with the review session id and reviewed head"
  t_contains "$(cat "$T/entire.log")" "prepare-worktree $T/work/.sandboxes/issue-1" "worktree prepared"
  t_contains "$(cat "$T/entire.log" | grep -n . | grep -E 'preflight|tripwire' | head -n 2 | tr '\n' ' ')" "preflight" "preflight before the push"
  t_contains "$(cat "$T/claude/calls/002.env")" "ENTIRE_TELEMETRY_OPTOUT=1" "Entire env reaches agents"
  t_contains "$(cat "$T/entire.log")" "tripwire" "tripwire after push"
}

test_entire_off_means_no_calls() {
  t_start; t_fake_entire; t_q_tests 1; t_q_build 1; t_q_review '[]'
  FACTORY_ENTIRE=0; export FACTORY_ENTIRE
  t_run run.sh --once; t_eq $? 0 "exit"
  [ -s "$T/entire.log" ] && t_fail "entire.sh called with FACTORY_ENTIRE=0: $(cat "$T/entire.log")"
  t_eq "$(jq -r '.hooks // "none"' "$(t_call_arg 2 --settings)")" none "no hooks"
}

test_tripwire_hit_stops_every_worker_and_files_p0() {
  t_start; t_fake_entire; t_q_tests 1; t_q_build 1
  echo 1 >"$T/entire.trip"
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(cat "$T/gh/vars/FACTORY_MODE" 2>/dev/null)" stop "FACTORY_MODE=stop"
  local f; f=$(grep -l '"Session data reached the public remote"' "$T"/gh/issues/*.json | head -n 1)
  [ -n "$f" ] && t_eq "$(jq -r '[.labels[].name] | sort | join(",")' "$f")" "P0,needs-human" "needs-human P0 issue" || t_fail "no tripwire issue"
  t_eq "$(t_labels 1)" ready "claim released"
  t_eq "$(t_pr_number)" "" "no PR after a tripwire hit"
}

test_needs_human_comment_includes_the_salvage_note() {
  t_start; t_fake_entire; t_q_tests 1; t_q_build 1 3.5 sess-A "$(t_build_struct blocked)"
  t_run run.sh --once
  t_contains "$(t_comments 1)" "on \`agent/1-greet-users\`: \`entire resume ck-123\`" "salvage note for the branch"
}

test_rejected_branch_push_is_retried_once() {
  t_start; t_q_tests 1; t_q_build 1; t_q_review '[]'
  printf '#!/bin/sh\n[ -f "%s/rejected-once" ] && exit 0\ntouch "%s/rejected-once"; echo "pre-push upload failed" >&2; exit 1\n' "$T" "$T" >"$T/origin.git/hooks/pre-receive"
  chmod +x "$T/origin.git/hooks/pre-receive"
  t_run run.sh --once; t_eq $? 0 "exit"
  [ -f "$T/rejected-once" ] || t_fail "first push was not rejected (test setup)"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "merged after the retry"
}

t_main
