# shellcheck shell=bash
# Shared helpers for the factory's own tests. Each *.test.sh sources this, defines test_* functions
# and ends with `t_main`. Every test runs in a subshell with a fresh sandbox:
#   $T/origin.git  bare origin          $T/work  clone with the factory scripts committed on main
#   $T/bin         fake gh + claude on PATH; FACTORY_GATE points at the fake gate
# Bash 3.2 compatible, like the scripts under test.

T_SRC=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd -P)
T_FAKES="$T_SRC/scripts/factory/test/fakes"
T_BASH=${T_BASH:-/bin/bash}

t_setup() {
  T=$(mktemp -d "${TMPDIR:-/tmp}/factory-test.XXXXXX") && T=$(cd "$T" && pwd -P)
  export TMPDIR="$T/tmp"; mkdir -p "$TMPDIR"   # everything the scripts create in TMPDIR goes with the sandbox
  export HOME="$T/home"; mkdir -p "$HOME"
  export GIT_AUTHOR_NAME=Test GIT_AUTHOR_EMAIL=test@example.com GIT_COMMITTER_NAME=Test GIT_COMMITTER_EMAIL=test@example.com
  export GIT_CONFIG_NOSYSTEM=1
  unset GIT_CONFIG_COUNT GH_TOKEN GITHUB_TOKEN CLAUDECODE
  # Values from the developer's shell must not leak into the runner under test.
  for v in $(env | sed -n 's/^\(FACTORY_[A-Z0-9_]*\)=.*/\1/p'); do unset "$v"; done
  git init -q --bare "$T/origin.git" && git --git-dir="$T/origin.git" symbolic-ref HEAD refs/heads/main
  git init -q "$T/work" && git -C "$T/work" symbolic-ref HEAD refs/heads/main
  mkdir -p "$T/work/scripts/factory" "$T/work/.claude/agents" "$T/work/docs" "$T/work/src"
  cp "$T_SRC"/scripts/factory/*.sh "$T_SRC"/scripts/factory/*.json "$T/work/scripts/factory/"
  cp -R "$T_SRC/scripts/factory/prompts" "$T_SRC/scripts/factory/schemas" "$T/work/scripts/factory/"
  rm -f "$T/work/scripts/factory/gate.sh" "$T/work/scripts/factory/entire.sh"
  printf '[user]\n\tname = Test\n\temail = test@example.com\n' >"$HOME/.gitconfig"   # agents get no GIT_* identity env
  cp "$T_SRC/.claude/agents/reviewer.md" "$T/work/.claude/agents/"
  echo "# rules" >"$T/work/AGENTS.md"; echo "# contract" >"$T/work/docs/factory.md"
  echo "export const app = 1;" >"$T/work/src/app.js"
  printf 'node_modules/\n.sandboxes/\n*.log\n' >"$T/work/.gitignore"
  cat >"$T/work/factory.config" <<'EOF'
FACTORY_TEST_CMD='npm test'
FACTORY_LINT_CMD='npm run lint'
EOF
  (cd "$T/work" && git add -A && git commit -qm "initial" && git remote add origin "$T/origin.git" && git push -q origin main) || { echo "setup failed" >&2; exit 1; }
  mkdir -p "$T/bin" "$T/gh/issues" "$T/gh/events" "$T/gh/comments" "$T/gh/prs" "$T/gh/vars" "$T/gh/perms" "$T/gh/hooks" "$T/claude/queue" "$T/gate"
  ln -s "$T_FAKES/gh" "$T/bin/gh"; ln -s "$T_FAKES/claude" "$T/bin/claude"
  export PATH="$T/bin:$PATH"
  export FAKE_GH_DIR="$T/gh" FAKE_CLAUDE_DIR="$T/claude" FAKE_GATE_DIR="$T/gate" FAKE_ORIGIN="$T/origin.git"
  export FACTORY_GATE="$T_FAKES/gate" FACTORY_BACKOFF_SECS=0 FACTORY_IDLE_SECS=0 FACTORY_NO_CAFFEINATE=1
  echo factory-bot >"$T/gh/user"
  t_perm factory-bot admin
  T_QN=0 T_FAILED=0
  cd "$T/work" || exit 1
}

# ---------- GitHub state ----------
t_perm() { mkdir -p "$T/gh/perms"; echo "$2" >"$T/gh/perms/$1"; }
t_var() { mkdir -p "$T/gh/vars"; printf '%s' "$2" >"$T/gh/vars/$1"; }
t_body() { # [criteria lines] [blocked by]
  local crit=${1-"- [ ] Given a user, when they open the page, then they see a greeting
- [ ] Given no name, when they open the page, then they see \"Hello, stranger\""}
  printf '### Outcome\nUsers get greeted.\n\n### Acceptance criteria\n%s\n\n### Out of scope\nEverything else.\n\n### Blocked by\n%s\n' "$crit" "${2:-None}"
}
t_issue() { # N title labels-csv author [ready-actor] [body] [state]
  local n=$1 title=$2 labels=$3 author=$4 actor=${5:-$4} body=${6-$(t_body)} state=${7:-OPEN}
  mkdir -p "$T/gh/issues" "$T/gh/events"
  jq -n --argjson n "$n" --arg t "$title" --arg b "$body" --arg l "$labels" --arg a "$author" --arg s "$state" \
    --arg at "$(printf '2026-11-%02dT10:00:00Z' $(( (n % 27) + 1 )))" \
    '{number: $n, title: $t, body: $b, state: $s, author: {login: $a}, createdAt: $at, assignees: [],
      url: "https://github.com/acme/app/issues/\($n)",
      labels: ($l | split(",") | map(select(. != "") | {name: .}))}' >"$T/gh/issues/$n.json"
  case ",$labels," in
    *,ready,*) jq -n --arg a "$actor" '[{event: "labeled", label: {name: "ready"}, actor: {login: $a}, created_at: "2026-11-01T09:00:00Z"}]' >"$T/gh/events/$n.json" ;;
    *) echo '[]' >"$T/gh/events/$n.json" ;;
  esac
}
t_issue_json() { cat "$T/gh/issues/$1.json"; }
t_labels() { jq -r '[.labels[].name] | sort | join(",")' "$T/gh/issues/$1.json"; }
t_comments() { jq -r '.[].body' "$T/gh/comments/$1.json" 2>/dev/null; }
t_pr_number() { ls "$T/gh/prs" 2>/dev/null | sed 's/\.json$//' | sort -n | head -n 1; }
t_runs() { echo "$1" >"$T/gh/runs.json"; }   # JSON array for gh run list
t_ci_red() { t_runs '[{"status":"completed","conclusion":"failure","headSha":"abc","workflowName":"CI","databaseId":7,"createdAt":"2026-11-28T09:00:00Z"}]'; }

# ---------- scripted claude responses ----------
t_q() { # name script-text
  T_QN=$((T_QN + 1)); printf '%s\n' "$2" >"$T/claude/queue/$(printf '%03d' "$T_QN")-$1"
}
t_envelope() { # structured-json [cost] [session] [is_error] [result-text]
  jq -cn --argjson s "$1" --argjson c "${2:-0.5}" --arg sid "${3:-sess-1}" --argjson e "${4:-false}" --arg r "${5:-ok}" \
    '{type: "result", subtype: (if $e then "error_during_execution" else "success" end), is_error: $e,
      session_id: $sid, total_cost_usd: $c, num_turns: 3, result: $r, structured_output: $s}'
}
t_build_struct() { # [status] [follow_ups-json] [extra jq]
  jq -cn --arg st "${1:-done}" --argjson f "${2:-[]}" '{status: $st, summary: "Adds a greeting to the page.",
    criteria: [{criterion: "Given a user | greeting", verified_by: "tests/greet.test.js::greets"}],
    assumptions: ["Greeting text is English"], manual_checks: ["Open / and read the greeting"],
    follow_ups: $f, tests_changed: []} | if $st == "blocked" then .blocked_reason = "Need the API key" else . end'
}
t_q_tests() { # N [cost] [session]
  t_q tests "mkdir -p tests src && echo 'test(\"greets\")' > tests/greet.test.js && echo 'export function greet() { throw new Error(\"not implemented\") }' > src/greet.js
git add tests/greet.test.js src/greet.js && git commit -qm 'test(#$1): acceptance tests'
echo '$(t_envelope "$(t_build_struct)" "${2:-1.0}" "${3:-sess-A}")'"
}
t_q_build() { # N [cost] [session] [struct]
  t_q build "echo 'export function greet() { return \"hi\" }' > src/greet.js && git add src/greet.js && git commit -qm 'feat(#$1): greet'
echo '$(t_envelope "${4:-$(t_build_struct)}" "${2:-3.5}" "${3:-sess-A}")'"
}
t_q_review() { # findings-json [contested-json] [cost] — head is read from the worktree at call time
  t_q review "head=\$(git rev-parse HEAD)
jq -cn --arg h \"\$head\" --argjson f '${1:-[]}' --argjson c '${2:-[]}' --argjson cost ${3:-0.4} '{type: \"result\", subtype: \"success\", is_error: false, session_id: \"rev-\\(\$h[0:7])\", total_cost_usd: \$cost, result: \"ok\",
  structured_output: {head: \$h, complete: true, criteria: [{criterion: \"greets\", status: \"met\", evidence: \"tests/greet.test.js\"}], findings: \$f, contested: \$c}}'"
}
t_finding() { # id [pattern] [file] [severity]
  jq -cn --arg id "$1" --arg p "${2:-unhandled-error}" --arg f "${3:-src/greet.js}" --arg s "${4:-action_required}" \
    '{id: $id, severity: $s, category: "bug", rule: "", pattern: $p, file: $f, line: 1, claim: "greet() crashes on empty input",
      failure_scenario: "greet(\"\") -> TypeError", suggested_test: "greet(\"\") returns Hello, stranger"}'
}
t_q_fix() { # N dispositions-json [commit:1|0] [status] [cost] [session]
  local commit_cmd=":"
  [ "${3:-1}" = 1 ] && commit_cmd="echo \"// fix \$$-$RANDOM\" >> src/greet.js && git add src/greet.js && git commit -qm 'fix(#$1): handle empty input'"
  t_q fix "$commit_cmd
jq -cn --argjson d '$2' --arg st '${4:-done}' --argjson c ${5:-5.0} --arg sid '${6:-sess-A}' '{type: \"result\", subtype: \"success\", is_error: false, session_id: \$sid, total_cost_usd: \$c, result: \"ok\", structured_output: ({status: \$st, dispositions: \$d} + (if \$st == \"blocked\" then {blocked_reason: \"needs a decision\"} else {} end))}'"
}
t_disp() { jq -cn --arg id "$1" --arg d "${2:-fixed}" '{id: $id, disposition: $d, evidence: "trace", commit: "abc", test: "tests/greet.test.js::empty"}'; }

# ---------- running the scripts ----------
t_run() { # script args... → $T/out, returns the exit code
  "$T_BASH" "$T/work/scripts/factory/$1" "${@:2}" >"$T/out" 2>&1
}
t_calls() { ls "$T/claude/calls" 2>/dev/null | grep -c '\.args$'; }
t_call_arg() { # call-number flag → the value after flag (newlines restored); empty if absent
  awk -v flag="$2" 'found { print; exit } $0 == flag "\036" { found = 1 }' "$T/claude/calls/$(printf '%03d' "$1").args" | tr '\036' '\n'
}
t_call_has() { tr -d '\036' <"$T/claude/calls/$(printf '%03d' "$1").args" | grep -qxF -- "$2"; }
t_gh_writes() { cat "$T/gh/writes" 2>/dev/null; }

# ---------- assertions ----------
t_fail() { echo "  FAIL: $*"; T_FAILED=1; }
t_eq() { [ "$1" = "$2" ] || t_fail "${3:-values differ}: expected [$2], got [$1]"; }
t_contains() { case $1 in *"$2"*) ;; *) t_fail "${3:-missing text}: [$2] not in output"; esac; }
t_not_contains() { case $1 in *"$2"*) t_fail "${3:-unexpected text}: [$2] found" ;; esac; }
t_out_contains() { t_contains "$(cat "$T/out")" "$1" "${2:-run output}"; }
t_no_leak() { # text name [msg] → fails if the name (hostname, username) is in the text as a whole word, in any case
  [ "${#2}" -ge 3 ] || return 0   # the redactors leave names under 3 characters alone
  if printf '%s\n' "$1" | grep -qiwF -- "$2"; then t_fail "${3:-leak}: [$2] found"; fi
}

t_main() {
  local fn pass=0 fail=0 failed="" log
  for fn in $(declare -F | awk '{print $3}' | grep '^test_'); do
    [ -n "${T_ONLY:-}" ] && ! echo "$fn" | grep -qE "$T_ONLY" && continue
    log=$(mktemp "${TMPDIR:-/tmp}/factory-test-log.XXXXXX")
    ( t_setup; "$fn"; [ "$T_FAILED" = 0 ] && rm -rf "$T" || echo "  (sandbox kept: $T)"; exit "$T_FAILED" ) >"$log" 2>&1
    if [ $? = 0 ]; then pass=$((pass + 1)); echo "ok   $fn"
    else fail=$((fail + 1)); failed="$failed $fn"; echo "FAIL $fn"; sed 's/^/     /' "$log" | tail -n 40; fi
    rm -f "$log"
  done
  echo "# $(basename "$0"): $pass passed, $fail failed${failed:+ ($failed )}"
  [ "$fail" = 0 ]
}
