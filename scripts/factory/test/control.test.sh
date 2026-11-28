#!/bin/bash
# Control and resilience: usage-limit back-off, login failure, signals, orphan sweep.
. "$(dirname "$0")/helpers.sh"

t_start() { t_perm alice write; t_issue 1 "Greet users" ready alice; }
t_limited() { t_q "limit$1" "echo '$(t_envelope null 0.1 sess-A true 'API Error: Claude usage limit reached')'"; }
t_dead_pid() { sh -c 'exit 0' & local p=$!; wait "$p"; echo "$p"; }
t_claim_comment() { # issue worker branch [pid → also a local worker record, as a worker on this machine leaves]
  local f="$T/gh/comments/$1.json"; [ -f "$f" ] || echo '[]' >"$f"
  [ -n "${4:-}" ] && mkdir -p .git/factory/workers && printf 'pid=%s\nissue=%s\nbranch=%s\n' "$4" "$1" "$3" >".git/factory/workers/$2"
  jq --arg b "<!-- factory:claim worker=$2 branch=$3 -->
Claimed." --argjson id "$((RANDOM + 1000))" '. + [{id: $id, created_at: "2026-11-28T08:00:00Z", user: {login: "factory-bot"}, body: $b}]' "$f" >"$f.tmp" && mv "$f.tmp" "$f"
}

test_usage_limit_backs_off_and_retries_the_same_call() {
  t_start; t_limited 1; t_limited 2; t_q_tests 1; t_q_build 1; t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(t_calls)" 5 "A, A retry, A retry, B, R"
  t_eq "$(cat "$T/claude/calls/001.prompt")" "$(cat "$T/claude/calls/003.prompt")" "same call retried"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "merged"
  t_not_contains "$(t_labels 1)" needs-human "a limit is not the issue's fault"
}

test_persistent_usage_limit_releases_the_claim_and_stops() {
  t_start; t_limited 1; t_limited 2; t_limited 3; t_limited 4
  t_run run.sh --once; t_eq $? 6 "exit 6: usage limit persists"
  t_eq "$(t_calls)" 4 "1 + 3 retries"
  t_eq "$(t_labels 1)" ready "claim released"
  t_contains "$(t_comments 1)" "factory:release" "release comment"
}

test_claude_login_failure_releases_and_exits_5() {
  t_start
  t_q tests "echo '$(t_envelope null 0 none true 'Not logged in · Please run /login')'"
  t_run run.sh --once; t_eq $? 5 "exit 5"
  t_eq "$(t_labels 1)" ready "released, never needs-human"
  t_eq "$(jq -r '.assignees | length' "$T/gh/issues/1.json")" 0 "unassigned"
  t_contains "$(t_comments 1)" "factory:release" "release comment"
  t_out_contains "claude"
}

test_sigterm_releases_the_claim_and_kills_only_its_own_processes() {
  t_start
  t_q tests "echo \$\$ > '$T/agent.pid'; exec sleep 120"
  sleep 300 & local decoy=$!
  "$T_BASH" scripts/factory/run.sh --once >"$T/out" 2>&1 & local runner=$!
  local i=0; while [ ! -s "$T/agent.pid" ] && [ $i -lt 100 ]; do sleep 0.1; i=$((i + 1)); done
  kill -TERM "$runner"; wait "$runner"; local rc=$?
  t_eq "$rc" 143 "exit after TERM"
  t_eq "$(t_labels 1)" ready "in-progress → ready"
  t_contains "$(t_comments 1)" "factory:release" "release comment"
  kill -0 "$(cat "$T/agent.pid")" 2>/dev/null && t_fail "agent process group still running"
  kill -0 "$decoy" 2>/dev/null || t_fail "killed a process the runner didn't start"
  kill "$decoy" 2>/dev/null
}

test_startup_sweep_marks_this_hosts_dead_claims_needs_human() {
  local dead live; dead=$(t_dead_pid)
  (exec -a "bash scripts/factory/run.sh" sleep 30) & live=$!
  t_issue 5 "Orphaned" in-progress alice; t_claim_comment 5 bot-dead agent/5-orphaned "$dead"
  t_issue 6 "Other host" in-progress alice; t_claim_comment 6 bot-elsewhere agent/6-x
  t_issue 7 "Live worker" in-progress alice; t_claim_comment 7 bot-live agent/7-x "$live"
  t_issue 8 "Released" "" alice; t_claim_comment 8 bot-gone agent/8-x "$dead"
  t_run run.sh --once; t_eq $? 0 "exit"
  t_contains "$(t_labels 5)" needs-human "dead local claim"
  t_not_contains "$(t_labels 5)" in-progress "in-progress removed"
  t_contains "$(t_comments 5)" "agent/5-orphaned" "names the branch"
  t_eq "$(t_labels 6)" in-progress "another machine's claim (no local record) untouched"
  t_eq "$(t_labels 7)" in-progress "live worker untouched"
  t_not_contains "$(t_labels 8)" needs-human "not in-progress: not an orphan"
  kill "$live" 2>/dev/null
}

t_main
