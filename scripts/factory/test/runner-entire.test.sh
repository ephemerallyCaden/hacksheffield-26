#!/bin/bash
# Entire integration (docs/factory.md → Entire): everything through scripts/factory/entire.sh; absent or off = no-op.
. "$(dirname "$0")/helpers.sh"

t_fake_entire() { # writes a fake entire.sh into the work tree's factory dir (calls logged to $T/entire.log)
  cat >"$T/work/scripts/factory/entire.sh" <<'EOF'
#!/bin/bash
echo "$*" >>"$FAKE_ENTIRE_LOG"
case $1 in
  available) exit "${FAKE_ENTIRE_AVAILABLE_RC:-0}" ;;
  graph-available) exit "${FAKE_ENTIRE_GRAPH_RC:-0}" ;;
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
t_entire_rules() { jq -c '[.permissions.allow[] | select(test("entire"))] | sort' "$1"; }   # settings file → its Entire allow rules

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
  FACTORY_ENTIRE=0 FACTORY_ENTIRE_GRAPH=0; export FACTORY_ENTIRE FACTORY_ENTIRE_GRAPH   # since #92, FACTORY_ENTIRE=0 alone still probes the graph
  t_run run.sh --once; t_eq $? 0 "exit"
  [ -s "$T/entire.log" ] && t_fail "entire.sh called with FACTORY_ENTIRE=0 FACTORY_ENTIRE_GRAPH=0: $(cat "$T/entire.log")"
  t_eq "$(jq -r '.hooks // "none"' "$(t_call_arg 2 --settings)")" none "no hooks"
  local i
  for i in 1 2 3; do t_eq "$(t_entire_rules "$(t_call_arg $i --settings)")" '[]' "call $i: no Entire rule"; done
}

test_capture_off_every_role_may_run_entire_graph_and_nothing_else_from_entire() {
  t_start; t_fake_entire; t_q_tests 1; t_q_build 1; t_q_review '[]'
  FAKE_ENTIRE_AVAILABLE_RC=1; export FAKE_ENTIRE_AVAILABLE_RC   # capture off: entire.sh available fails; FACTORY_ENTIRE_GRAPH=auto
  t_run run.sh --once; t_eq $? 0 "exit"
  local i s
  for i in 1 2 3; do
    s=$(t_call_arg $i --settings)
    t_eq "$(t_entire_rules "$s")" '["Bash(entire graph *)"]' "call $i: entire graph and no other Entire rule"
    t_eq "$(jq -r '.hooks // "none"' "$s")" none "call $i: no Entire hooks"
    t_contains "$(t_call_arg $i --append-system-prompt)" 'entire graph query' "call $i is told to use the graph"
  done
  t_contains "$(cat "$T/claude/calls/001.env")" "ENTIRE_TELEMETRY_OPTOUT=1" "the graph runs with Entire's opt-outs"
  t_not_contains "$(cat "$T/entire.log")" "allow-rules" "capture's allow rules not read"
  t_not_contains "$(cat "$T/entire.log")" "claude-hooks" "capture's hooks not read"
}

test_graph_forced_on_with_capture_off_gives_every_role_only_the_graph_rule() {
  FACTORY_ENTIRE=0 FACTORY_ENTIRE_GRAPH=1; export FACTORY_ENTIRE FACTORY_ENTIRE_GRAPH   # no entire.sh in this sandbox
  . scripts/factory/config.sh && . scripts/factory/lib.sh
  local r s="$T/s.json"
  for r in tests build review; do
    factory_role_settings "$r" "$s" || t_fail "$r settings"
    t_eq "$(t_entire_rules "$s")" '["Bash(entire graph *)"]' "$r: only entire graph"
    t_eq "$(jq -r '.hooks // "none"' "$s")" none "$r: no hooks"
  done
  FACTORY_ENTIRE_GRAPH=auto
  factory_role_settings build "$s"
  t_eq "$(t_entire_rules "$s")" '[]' "auto without a working graph: no rule"
  t_not_contains "$(factory_system_prompt build)" "entire graph" "auto without a working graph: not in the prompt"
}

test_graph_off_takes_the_graph_rule_from_every_role_and_capture_on_is_unchanged() {
  t_fake_entire
  . scripts/factory/config.sh && . scripts/factory/lib.sh
  local r s="$T/s.json"
  for r in tests build review; do
    factory_role_settings "$r" "$s"
    t_eq "$(t_entire_rules "$s")" '["Bash(entire graph *)","Bash(entire why *)"]' "capture on, graph auto: $r keeps Entire's vetted rules"
  done
  FACTORY_ENTIRE_GRAPH=0
  for r in tests build review; do
    factory_role_settings "$r" "$s"
    t_eq "$(t_entire_rules "$s")" '["Bash(entire why *)"]' "FACTORY_ENTIRE_GRAPH=0: $r has no graph rule, the rest of capture stays"
    t_not_contains "$(factory_system_prompt "$r")" "entire graph" "FACTORY_ENTIRE_GRAPH=0: $r prompt doesn't mention the graph"
  done
  factory_role_settings build "$s"
  t_eq "$(jq -r '.hooks.Stop[0].hooks[0].command' "$s")" "entire hooks claude-code stop" "FACTORY_ENTIRE_GRAPH=0: build keeps Entire's hooks"
  factory_role_settings review "$s"
  t_eq "$(jq -r '.hooks // "none"' "$s")" none "FACTORY_ENTIRE_GRAPH=0: review still gets no hooks"
}

test_graph_on_every_role_must_start_code_discovery_with_a_graph_query_and_graph_off_says_nothing() { # #130
  FACTORY_ENTIRE_GRAPH=1; export FACTORY_ENTIRE_GRAPH
  . scripts/factory/config.sh && . scripts/factory/lib.sh
  FACTORY_ISSUE=1 FACTORY_BRANCH=agent/1-greet-users
  local r p want
  for r in tests build review; do
    p=$(factory_system_prompt "$r")
    for want in \
      'Your first code-discovery call MUST be `entire graph query --repo . --profile full --head --format agent --max-context-bytes 4096 --query "<the issue title>"`' \
      'before you Read, Grep or Glob any source file' \
      'MUST also go through the graph: `entire graph def' '`entire graph neighbors' '`entire graph impact' \
      'Use Grep only for literal strings, config keys and file names' 'fall back to Read/Grep for that one query'; do
      t_contains "$p" "$want" "graph on: $r prompt"
    done
  done
  t_contains "$(factory_system_prompt build)" "You are a headless factory agent" "build prompt keeps the factory text"
  t_contains "$(factory_system_prompt review)" "You review one pull request" "review prompt keeps reviewer.md"
  FACTORY_ENTIRE_GRAPH=0
  for r in tests build review; do
    p=$(factory_system_prompt "$r")
    for want in 'entire graph' 'code-discovery call MUST' 'Use Grep only'; do
      t_not_contains "$p" "$want" "graph off: $r prompt"
    done
  done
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
