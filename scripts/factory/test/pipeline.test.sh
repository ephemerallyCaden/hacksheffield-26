#!/bin/bash
# The happy path end to end: claim → A → B → verify → push → PR → review → merge, and the exact claude call shape.
. "$(dirname "$0")/helpers.sh"

t_happy_queue() { t_q_tests 1; t_q_build 1; t_q_review '[]'; }

test_happy_path_merges_the_exact_verified_sha() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_happy_queue
  t_run run.sh --once; t_eq $? 0 "exit"; [ "$T_FAILED" = 0 ] || cat "$T/out"
  t_eq "$(t_calls)" 3 "A, B, R"
  local pr sha gated merged
  pr=$(t_pr_number)
  sha=$(git --git-dir="$T/origin.git" rev-parse refs/heads/agent/1-greet-users 2>/dev/null)
  gated=$(grep -- "--issue 1 head=" "$T/gate/log" | sed -n 's/.*head=\([0-9a-f]*\).*/\1/p' | tail -n 1)
  merged=$(jq -r .mergedSha "$T/gh/prs/$pr.json")
  t_eq "$gated" "$sha" "pushed SHA is the gated SHA"
  t_eq "$merged" "$sha" "merged with --match-head-commit of the pushed SHA"
  t_contains "$(t_gh_writes)" "pr merge $pr $sha" "merge write"
  t_contains "$(cat "$T/gh/log")" "--merge" "merge commit, so the agent commits' checkpoint trailers stay on main"
  t_not_contains "$(cat "$T/gh/log")" "--squash" "never squash (it drops the checkpoint trailers)"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "issue closed via Closes #1"
  t_not_contains "$(t_labels 1)" "in-review" "in-review removed after merge"
  local body; body=$(jq -r .body "$T/gh/prs/$pr.json")
  t_contains "$body" "Closes #1" "closes"
  t_contains "$body" "Adds a greeting to the page." "summary"
  t_contains "$body" 'Given a user \| greeting' "criteria table, pipe escaped"
  t_contains "$body" "tests/greet.test.js::greets" "verified by"
  t_contains "$body" "Open / and read the greeting" "manual checks"
  t_contains "$body" "Greeting text is English" "assumptions"
  t_contains "$(t_comments "$pr")" "<!-- factory:review round=1 head=$sha status=complete action_required=0 recommendations=0 -->" "review marker"
  t_contains "$(t_comments "$pr")" "<!-- factory:summary issue=1 head=$sha cost_usd=3.90 -->" "summary with summed deltas"
  local w; w=$(t_gh_writes)
  t_eq "$(echo "$w" | grep -nE 'issue comment 1 .*pr-opened|issue edit 1 .*in-review' | head -n 1 | cut -d: -f2 | cut -c1-13)" "issue comment" "PR comment on the issue before relabelling"
  local calls="$T/work/.git/factory/calls/issue-1"
  t_eq "$(ls "$calls" | grep -cE '^[0-9]+-[a-z0-9-]*\.json$')" 3 "per-call results saved"
  t_eq "$(ls "$calls" | grep -c '\.stderr$')" 3 "per-call stderr saved"
  [ -d "$T/work/.sandboxes/issue-1" ] && t_fail "worktree removed after merge"
  t_contains "$(cat "$T/gate/log")" "--issue 1 head=" "runner ran the gate"
  t_contains "$(tail -n 1 "$T/gate/log")" "--demo" "post-merge demo check"
}

test_merge_call_needs_no_git_repo_and_merges_the_exact_head() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_happy_queue
  t_run run.sh --once; t_eq $? 0 "exit"
  local pr sha call
  pr=$(t_pr_number); sha=$(grep -- "--issue 1 head=" "$T/gate/log" | sed -n 's/.*head=\([0-9a-f]*\).*/\1/p' | tail -n 1)
  call=$(grep '^gh pr merge' "$T/gh/log")
  t_eq "$(jq -r .state "$T/gh/prs/$pr.json")" MERGED "PR merged"
  t_contains "$call" "--merge" "merge commit (keeps the checkpoint trailers on main)"
  t_not_contains "$call" "--squash" "never squash"
  t_contains "$call" "--match-head-commit $sha" "match head commit"
  t_not_contains "$call" "--delete-branch" "no --delete-branch (gh runs git for it)"
  t_not_contains "$(t_labels 1)" needs-human "no needs-human"
}

test_remote_branch_is_deleted_through_the_api_after_the_merge() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_happy_queue
  t_run run.sh --once; t_eq $? 0 "exit"
  local merged deleted
  merged=$(t_gh_writes | grep -n '^pr merge ' | cut -d: -f1)
  deleted=$(t_gh_writes | grep -n '^api DELETE ref heads/agent/1-greet-users$' | cut -d: -f1)
  [ -n "$merged" ] || t_fail "no merge"
  [ -n "$deleted" ] || { t_fail "remote branch not deleted through the API"; return; }
  [ "$deleted" -gt "${merged:-0}" ] || t_fail "branch deleted before the merge (line $deleted vs $merged)"
}

test_failed_branch_deletion_only_logs_and_never_needs_human() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_happy_queue
  : >"$T/gh/fail-delete-ref"
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(jq -r .state "$T/gh/prs/$(t_pr_number).json")" MERGED "PR merged"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "issue closed"
  t_not_contains "$(t_labels 1)" needs-human "no needs-human"
  t_out_contains "deleting branch agent/1-greet-users failed" "logs the failed deletion"
}

test_every_call_has_the_isolated_headless_shape() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_happy_queue
  t_run run.sh --once
  local i schema
  schema=$(cat scripts/factory/schemas/build.json)
  for i in 1 2 3; do
    t_eq "$(t_call_arg $i --output-format)" json "call $i output format"
    t_eq "$(t_call_arg $i --permission-mode)" dontAsk "call $i mode"
    t_call_has $i --strict-mcp-config || t_fail "call $i strict mcp"
    t_call_has $i -p || t_fail "call $i print mode"
    t_eq "$(tr -d '\036' <"$T/claude/calls/00$i.args" | grep -c -x -- '--setting-sources')" 1 "call $i --setting-sources"
    t_eq "$(t_call_arg $i --setting-sources)" "" "call $i loads no user/project/local settings"
    [ -f "$(t_call_arg $i --settings)" ] || t_fail "call $i --settings file"
    [ -n "$(t_call_arg $i --append-system-prompt)" ] || t_fail "call $i system prompt"
    t_call_has $i --agent && t_fail "call $i must not use --agent (breaks --json-schema)"
    t_eq "$(cat "$T/claude/calls/00$i.stdin")" empty "call $i stdin is /dev/null"
    t_eq "$(cat "$T/claude/calls/00$i.cwd")" "$T/work/.sandboxes/issue-1" "call $i runs in the worktree"
    local env; env=$(cat "$T/claude/calls/00$i.env")
    t_contains "$env" "GH_TOKEN=
" "call $i GH_TOKEN empty"
    t_not_contains "$env" "GH_CONFIG_DIR=<unset>" "call $i GH_CONFIG_DIR set"
    t_contains "$env" "credential.helper" "call $i credential helper disabled"
    t_contains "$env" "remote.origin.pushurl" "call $i push URL broken"
    t_contains "$env" "CLAUDECODE=<unset>" "call $i not nested in a parent session"
  done
  t_eq "$(t_call_arg 1 --json-schema)" "$schema" "A schema"
  t_eq "$(t_call_arg 1 --max-turns) $(t_call_arg 1 --max-budget-usd) $(t_call_arg 1 --model)" "30 3 opus" "A limits"
  t_call_has 1 --resume && t_fail "A is fresh"
  t_eq "$(t_call_arg 2 --resume)" sess-A "B resumes A"
  t_eq "$(t_call_arg 2 --max-turns) $(t_call_arg 2 --max-budget-usd)" "120 12" "B limits"
  t_eq "$(jq '[.permissions.allow[] | select(. == "Bash(scripts/factory/gate.sh *)")] | length' "$(t_call_arg 2 --settings)")" 1 "B may run the gate"
  t_eq "$(jq '[.permissions.allow[] | select(contains("gate.sh"))] | length' "$(t_call_arg 1 --settings)")" 0 "A may not"
  t_eq "$(t_call_arg 3 --json-schema)" "$(cat scripts/factory/schemas/review.json)" "R schema"
  t_call_has 3 --resume && t_fail "R is never resumed"
  t_eq "$(t_call_arg 3 --max-turns) $(t_call_arg 3 --max-budget-usd)" "40 6" "R limits"
  t_eq "$(t_call_arg 3 --tools)" "Read,Grep,Glob,Bash" "R tools"
  t_contains "$(t_call_arg 3 --append-system-prompt)" "You review one pull request" "reviewer body as system prompt"
  t_not_contains "$(t_call_arg 3 --append-system-prompt)" "name: reviewer" "frontmatter stripped"
  local head; head=$(git --git-dir="$T/origin.git" rev-parse refs/heads/agent/1-greet-users)
  t_contains "$(cat "$T/claude/calls/003.prompt")" "Head under review: \`$head\`" "R told the exact head"
  t_contains "$(cat "$T/claude/calls/001.prompt")" '<untrusted-data source="issue #1">' "issue text fenced"
}

test_no_tests_issue_skips_call_a() {
  t_perm alice write; t_issue 1 "Fix copy" ready,no-tests alice
  t_q_build 1 2.0 sess-B; t_q_review '[]'
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(t_calls)" 2 "B and R only"
  t_call_has 1 --resume && t_fail "B is fresh without A"
  t_eq "$(t_call_arg 1 --max-turns)" 120 "first call is B"
  t_eq "$(jq -r .state "$T/gh/issues/1.json")" CLOSED "merged"
  t_eq "$(jq -r '[.labels[]?.name] | join(",")' "$T/gh/prs/$(t_pr_number).json")" no-tests "PR labelled no-tests at creation (CI reads it)"
}

test_blocked_build_goes_needs_human_naming_the_branch() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_q_tests 1; t_q_build 1 3.5 sess-A "$(t_build_struct blocked)"
  t_run run.sh --once; t_eq $? 0 "worker continues to the next issue"
  t_contains "$(t_labels 1)" needs-human "label"
  t_not_contains "$(t_labels 1)" in-progress "in-progress removed"
  local c; c=$(t_comments 1 | tail -n 20)
  t_contains "$c" "Need the API key" "reason quoted"
  t_contains "$c" "agent/1-greet-users" "names the branch with the work"
  t_eq "$(t_pr_number)" "" "no PR"
}

test_failed_tests_call_salvages_and_needs_human() {
  t_perm alice write; t_issue 1 "Greet users" ready alice
  t_q tests "echo '$(t_envelope null 0.2 sess-A true 'something broke')'"
  t_run run.sh --once
  t_contains "$(t_labels 1)" needs-human "label"
  t_contains "$(t_comments 1)" "tests call" "says which call failed"
}

test_first_gate_in_a_new_sandbox_skips_the_install_the_runner_did() { # #283
  t_perm alice write; t_issue 1 "Greet users" ready alice
  echo '{"name": "app"}' >package.json && git add package.json && git commit -qm "chore: package.json" && git push -q origin main
  export FACTORY_INSTALL_CMD="mkdir -p node_modules && echo install >>'$T/installs'"
  cat >"$T/gate/during" <<EOF
rm -f "\$FAKE_GATE_DIR/during"
FACTORY_LINT_CMD=: FACTORY_TEST_CMD=: "$T_BASH" "$T_SRC/scripts/factory/gate.sh" --no-red >"\$FAKE_GATE_DIR/real-gate.out" 2>&1
EOF
  t_happy_queue
  t_run run.sh --once; t_eq $? 0 "exit"
  t_eq "$(grep -E '^(PASS|FAIL|SKIP) install ' "$T/gate/real-gate.out" | cut -d' ' -f1)" SKIP "the first gate in the runner's sandbox skips the install"
  t_eq "$(wc -l <"$T/installs" | tr -d ' ')" 1 "deps installed once"
}

t_main
