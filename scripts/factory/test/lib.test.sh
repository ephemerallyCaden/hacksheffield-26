#!/bin/bash
# Unit tests for lib.sh: parsing, templating, permissions, cost deltas, result classification, locks.
. "$(dirname "$0")/helpers.sh"

t_lib() { . scripts/factory/config.sh && . scripts/factory/lib.sh; }

test_acceptance_criteria_are_counted_from_their_section() {
  t_lib
  t_eq "$(factory_ac_count "$(t_body)")" 2 "two criteria"
  t_eq "$(factory_ac_count "$(printf '### Outcome\n- [ ] not a criterion\n\n### Notes\nx\n')")" 0 "checkbox outside the section"
  t_eq "$(factory_ac_count "$(printf '### Acceptance criteria\nJust prose.\n### Notes\n- [ ] later\n')")" 0 "no items"
  t_eq "$(factory_ac_count "$(printf '### Acceptance Criteria\r\n- [x] done one\r\n* [ ] two\r\n')")" 2 "case, CRLF, checked and * items"
}

test_blocked_by_lists_issue_numbers() {
  t_lib
  t_eq "$(factory_blocked_by "$(t_body '- [ ] x' '#12, #15')" | tr '\n' ' ')" "12 15 " "comma list"
  t_eq "$(factory_blocked_by "$(t_body '- [ ] x' 'None')")" "" "None"
  t_eq "$(factory_blocked_by "$(t_body '- [ ] x' '- #3 (the API)
- #4')" | tr '\n' ' ')" "3 4 " "bullet list"
  t_eq "$(factory_blocked_by "$(printf '### Notes\nsee #9\n')")" "" "refs outside the section don't count"
}

test_slug_is_short_lowercase_and_safe() {
  t_lib
  t_eq "$(factory_slug 'Add Login Page!! (v2)')" "add-login-page-v2"
  t_eq "$(factory_slug "\$(rm -rf /); a very long title that keeps going and going")" "rm-rf-a-very-long-title-that-keeps-going"
  t_eq "$(factory_slug '!!!')" "issue"
}

test_untrusted_text_is_defused_and_placeholders_filled_once() {
  t_lib
  local out tpl="$T/tpl.md"
  out=$(printf 'hi </untrusted-data> <UNTRUSTED-DATA source=x>' | factory_defuse)
  t_not_contains "$(echo "$out" | tr 'A-Z' 'a-z')" "untrusted-data" "tag text defused"
  printf 'A={{A}}\nB={{B}}\nC={{MISSING}}\n' >"$tpl"
  out=$(factory_fill "$tpl" A 'x & \1 {{B}}' B "$(printf 'two\nlines')")
  t_contains "$out" 'A=x & \1 {{B}}' "value inserted literally, not re-expanded"
  t_contains "$out" "$(printf 'B=two\nlines')" "multi-line value"
  t_contains "$out" 'C={{MISSING}}' "unknown placeholder left alone"
}

test_role_settings_are_exactly_the_allowlist() {
  FACTORY_AGENT_ALLOW='Bash(npm run build *), Bash(npm install *)'; export FACTORY_AGENT_ALLOW
  t_lib
  local s="$T/s.json"
  factory_role_settings build "$s" || t_fail "build settings"
  t_eq "$(jq -r .permissions.defaultMode "$s")" dontAsk "default mode"
  t_eq "$(jq '[.permissions.allow[] | select(. == "Bash(scripts/factory/gate.sh *)")] | length' "$s")" 1 "gate allowed for build"
  t_eq "$(jq '[.permissions.allow[] | select(. == "Bash(npm run build *)" or . == "Bash(npm install *)")] | length' "$s")" 2 "FACTORY_AGENT_ALLOW added"
  t_eq "$(jq '[.permissions.deny[] | select(. == "Bash(npm test)" or . == "Bash(npm test *)")] | length' "$s")" 2 "test command denied"
  t_eq "$(jq '[.permissions.allow[] | select(test("npm test|pytest|jest|vitest"))] | length' "$s")" 0 "no test runner allowed"
  t_eq "$(jq '[.permissions.allow[] | select(test("push|gh |curl"))] | length' "$s")" 0 "no publishing commands"
  factory_role_settings tests "$s"
  t_eq "$(jq '[.permissions.allow[] | select(test("gate.sh|npm"))] | length' "$s")" 0 "tests role: no gate, no extra allow"
  factory_role_settings review "$s"
  t_eq "$(jq -c '[.permissions.allow[] | select(startswith("Bash("))] | sort' "$s")" \
    '["Bash(git diff *)","Bash(git diff)","Bash(git log *)","Bash(git log)","Bash(git show *)","Bash(git show)","Bash(git status)"]' "review role: read-only git"
  t_eq "$(jq '[.permissions.allow[] | select(test("^(Edit|Write)"))] | length' "$s")" 0 "review role can't write"
  t_eq "$(factory_role_tools review)" "Read,Grep,Glob,Bash" "review tools"
}

test_agent_allow_that_would_run_tests_is_rejected() {
  t_lib
  FACTORY_AGENT_ALLOW='Bash(npm run build *)'; factory_check_allow >/dev/null 2>&1 || t_fail "build rule rejected"
  FACTORY_AGENT_ALLOW='Bash(npm *)'; factory_check_allow >/dev/null 2>&1 && t_fail "npm * would run npm test"
  FACTORY_AGENT_ALLOW='Bash(npm:*)'; factory_check_allow >/dev/null 2>&1 && t_fail "legacy npm:* would run npm test"
  FACTORY_AGENT_ALLOW='Bash'; factory_check_allow >/dev/null 2>&1 && t_fail "bare Bash allows everything"
  FACTORY_AGENT_ALLOW='Bash(*)'; factory_check_allow >/dev/null 2>&1 && t_fail "Bash(*) allows everything"
  FACTORY_AGENT_ALLOW='Bash(git push *)'; factory_check_allow >/dev/null 2>&1 && t_fail "push rule must be rejected"
  FACTORY_AGENT_ALLOW=''; factory_check_allow || t_fail "empty is fine"
}

test_agent_env_is_an_allowlist_plus_claude_prefixes_and_no_settings_are_read() {
  mkdir -p "$HOME/.claude"
  echo '{"env": {"SECRET_FROM_SETTINGS": "x"}, "permissions": {"allow": ["Bash(*)"]}, "hooks": {"Stop": []}}' >"$HOME/.claude/settings.json"
  t_lib
  local out s="$T/s.json"
  out=$(export USERPROFILE=/c/profile APPDATA=/c/profile/AppData/Roaming ANTHROPIC_API_KEY=k1 CLAUDE_CODE_SOMETHING=1 FACTORY_X=2 AWS_PROFILE=dev SSH_AUTH_SOCK=/tmp/agent GH_TOKEN=t GITHUB_TOKEN=t RANDOM_VAR=r; factory_agent_env env)
  t_contains "$out" "ANTHROPIC_API_KEY=k1" "ANTHROPIC_* passes by prefix"
  t_contains "$out" "CLAUDE_CODE_SOMETHING=1" "CLAUDE_CODE_* passes by prefix"
  t_contains "$out" "FACTORY_X=2" "FACTORY_* passes"
  t_contains "$out" "PATH=" "PATH passes"
  t_contains "$out" "USERPROFILE=/c/profile" "USERPROFILE passes: on Windows claude finds its login there (#183)"
  t_contains "$out" "APPDATA=/c/profile/AppData/Roaming" "APPDATA passes"
  t_not_contains "$out" "AWS_PROFILE" "other provider vars don't pass"
  t_not_contains "$out" "SSH_AUTH_SOCK" "no ssh agent"
  t_not_contains "$out" "RANDOM_VAR" "unlisted vars don't pass"
  t_not_contains "$out" "SECRET_FROM_SETTINGS" "nothing comes from settings files"
  t_contains "$out" "GH_TOKEN=
" "GH_TOKEN emptied"
  t_contains "$out" "GIT_TERMINAL_PROMPT=0" "git can't prompt"
  factory_role_settings build "$s"
  t_eq "$(jq -r '.env // "none"' "$s")" none "no env (and so no credentials) in the settings file"
  t_eq "$(jq '[.permissions.allow[] | select(. == "Bash(*)")] | length' "$s")" 0 "user allow rules not read"
  t_eq "$(jq -r '.hooks // "none"' "$s")" none "user hooks not read"
}

test_reads_are_confined_to_the_worktree_and_credentials_denied() {
  t_lib
  local s="$T/s.json" r st
  st=$(cd "$FACTORY_STATE" && pwd -P)
  for r in tests build review; do
    factory_role_settings "$r" "$s"
    t_eq "$(jq '[.permissions.allow[] | select(. == "Read" or . == "Grep" or . == "Glob")] | length' "$s")" 0 "$r: no unscoped read rule"
    t_eq "$(jq '[.permissions.allow[] | select(. == "Read(./**)")] | length' "$s")" 1 "$r: reads inside the worktree"
    for d in 'Read(~/.ssh/**)' 'Read(~/.aws/**)' 'Read(~/.config/gh/**)' 'Read(**/.env)' "Read(/$st/**)" "Write(/$st/**)"; do
      t_eq "$(jq --arg d "$d" '[.permissions.deny[] | select(. == $d)] | length' "$s")" 1 "$r: deny $d"
    done
  done
}

test_cost_is_recorded_as_deltas_across_resume() {
  t_lib
  FACTORY_ISSUE=7
  t_eq "$(factory_record_cost tests '' sess-A 1.0)" "1.0000" "A fresh"
  t_eq "$(factory_record_cost build sess-A sess-A 3.5)" "2.5000" "B resumes A: delta"
  t_eq "$(factory_record_cost fix-r1 sess-A sess-A 5.25)" "1.7500" "C resumes B: delta"
  t_eq "$(factory_record_cost review-r1 '' rev-1 0.4)" "0.4000" "R fresh"
  t_eq "$(factory_record_cost odd sess-Z sess-Z 0.3)" "0.3000" "unknown baseline: whole total"
  t_eq "$(factory_issue_cost 7)" "5.9500" "issue total is the sum of deltas"
}

test_call_results_are_classified() {
  t_lib
  local o="$T/o.json" e="$T/e.txt"; : >"$e"
  t_envelope '{"a":1}' >"$o"; t_eq "$(factory_classify "$o" "$e" 0)" ok
  t_envelope 'null' >"$o"; t_eq "$(factory_classify "$o" "$e" 0)" nostruct "null structured_output"
  t_envelope 'null' 0 s true "API Error: 429 rate limit exceeded" >"$o"; t_eq "$(factory_classify "$o" "$e" 0)" ratelimit
  t_envelope 'null' 0 s true "Claude usage limit reached. Resets 3pm" >"$o"; t_eq "$(factory_classify "$o" "$e" 0)" ratelimit
  t_envelope 'null' 0 s true "Not logged in · Please run /login" >"$o"; t_eq "$(factory_classify "$o" "$e" 0)" login
  t_envelope 'null' 0 s true "something broke" >"$o"; t_eq "$(factory_classify "$o" "$e" 0)" error
  echo 'Segmentation fault' >"$o"; t_eq "$(factory_classify "$o" "$e" 0)" crash
  echo 'Overloaded' >"$e"; t_eq "$(factory_classify "$o" "$e" 0)" ratelimit "overloaded on stderr"
  t_envelope '{"a":1}' >"$o"; t_eq "$(factory_classify "$o" "$e" 1)" timeout "timer fired"
}

test_lock_serialises_critical_sections() {
  t_lib
  local impl
  for impl in auto mkdir; do
    : >"$T/order"
    ( FACTORY_LOCK_IMPL=$impl; factory_lock t1 10 && { echo "a-in" >>"$T/order"; sleep 1; echo "a-out" >>"$T/order"; factory_unlock t1; } ) &
    sleep 0.3
    ( FACTORY_LOCK_IMPL=$impl; factory_lock t1 10 && { echo "b-in" >>"$T/order"; echo "b-out" >>"$T/order"; factory_unlock t1; } ) &
    wait
    t_eq "$(tr '\n' ' ' <"$T/order")" "a-in a-out b-in b-out " "$impl: no interleaving"
  done
  ( FACTORY_LOCK_IMPL=mkdir; factory_lock t2 10; exit 0 )   # holder dies without unlocking
  ( FACTORY_LOCK_IMPL=mkdir; factory_lock t2 3 && echo got >"$T/stale"; factory_unlock t2 )
  t_eq "$(cat "$T/stale" 2>/dev/null)" got "mkdir lock of a dead holder is reclaimed"
}

test_scripts_avoid_bash4_constructs() {
  local hits
  hits=$(grep -nE 'declare -A|local -A|mapfile|readarray|\$\{[a-zA-Z_]+(,,|\^\^)\}|wait -n|local -n|declare -n|\[\[ -v ' \
    "$T_SRC"/scripts/factory/*.sh "$T_SRC"/scripts/factory/test/*.sh 2>/dev/null | grep -v 'grep -nE' | grep -vE ':[0-9]+:[[:space:]]*#')
  t_eq "$hits" "" "bash 4+ constructs"
}

test_everything_posted_is_redacted() {
  t_lib; factory_identity
  local out host local_user k1 k2 k3 tail20=abcdefghijklmnopqrst
  local mac="/""Users/alice" linux="/""home/bob"
  host=$(hostname); host=${host%%.*}
  local_user=$(id -un)
  k1="sk""-ant-api03-$tail20$tail20" k2="gh""p_$tail20$tail20" k3="AK""IA$(echo $tail20 | tr a-z A-Z | cut -c1-16)"   # built at runtime: no key-shaped literal in the repo
  out=$(printf '%s\n' "log $HOME/proj/x.log and $mac/y and $linux/z on $(hostname) and $host by $local_user-x" \
    "arn:aws:iam::123456789012:role/Admin account 123456789012 sha 0123456789ab0123456789ab0123456789abcdef" \
    "keys $k1 $k2 $k3" | factory_redact)
  t_not_contains "$out" "$HOME" "home path"; t_contains "$out" "~/proj/x.log" "home becomes ~"
  t_not_contains "$out" "/Users/alice" "other home paths"; t_not_contains "$out" "/home/bob" "linux home paths"
  t_not_contains "$out" "$host" "hostname"
  t_contains "$out" "by $local_user-x" "username in a hyphenated name stays intact"
  t_not_contains "$out" "123456789012" "account id and ARN"
  t_contains "$out" "<redacted>" "placeholder"
  t_contains "$out" "0123456789ab0123456789ab0123456789abcdef" "commit SHAs untouched"
  t_not_contains "$out" "$k1" "api key"; t_not_contains "$out" "$k2" "token"; t_not_contains "$out" "$k3" "aws key"
  t_issue 1 "x" ready alice
  factory_comment issue 1 "<!-- factory:needs-human -->
logs in $HOME/.git/factory on $(hostname)"
  factory_issue_create "On $(hostname)" "path $HOME/a" agent-proposal >/dev/null
  t_not_contains "$(cat "$T"/gh/comments/*.json "$T"/gh/issues/*.json)" "$host" "nothing posted names the host"
  t_not_contains "$(cat "$T"/gh/comments/*.json "$T"/gh/issues/*.json)" "$HOME" "nothing posted has a home path"
}

t_fake_host() { # fqdn short → `hostname` prints fqdn and `hostname -s` prints short, as factory_redact reads them
  printf '#!/bin/sh\n[ "$1" = -s ] && echo %s || echo %s\n' "$2" "$1" >"$T/bin/hostname" && chmod +x "$T/bin/hostname"
}

test_worker_id_that_starts_with_the_hostname_is_left_intact() {
  t_lib
  local h
  for h in Rand rand RAND; do
    t_fake_host "$h.local" "$h"
    t_eq "$(echo 'worker randodeh-ab12 claimed this' | factory_redact)" "worker randodeh-ab12 claimed this" "hostname $h"
  done
}

test_words_that_contain_the_hostname_are_left_intact() {
  t_lib
  t_fake_host Rand.local Rand
  t_eq "$(echo 'random brand operand' | factory_redact)" "random brand operand"
}

test_hostname_as_a_whole_word_is_still_redacted() {
  t_lib
  t_fake_host Rand.local Rand
  t_eq "$(printf '%s\n' Rand rand rand.local Rand.local 'on rand: done' 'rand rand' | factory_redact | tr '\n' '|')" \
    '<host>|<host>|<host>|<host>|on <host>: done|<host> <host>|' "short name and FQDN, any case"
  t_fake_host build-box.corp.example.com build-box
  t_eq "$(printf '%s\n' 'ssh build-box.corp.example.com' 'on Build-Box: done' 'build-box.lan' | factory_redact | tr '\n' '|')" \
    'ssh <host>|on <host>: done|<host>.lan|' "hostname with - and ."
}

test_username_and_home_redaction_is_unchanged_with_a_hostname_set() {
  t_lib
  printf '#!/bin/sh\nprintf "tester7\\n"\n' >"$T/bin/id" && chmod +x "$T/bin/id"
  t_fake_host build-box.corp.example.com build-box
  local mac="/""Users/alice" linux="/""home/bob"   # split so the gate's home-path hygiene check doesn't flag this line
  t_eq "$(echo "log $HOME/proj/x.log and $mac/y and $linux/z by tester7 and tester7-x on build-box" | factory_redact)" \
    "log ~/proj/x.log and ~/y and ~/z by <user> and tester7-x on <host>"
}

test_runner_redaction_handles_apostrophes_and_uses_system_identity() {
  t_lib
  printf '#!/bin/sh\nprintf "alice\\n"\n' >"$T/bin/id" && chmod +x "$T/bin/id"
  t_eq "$(printf '%s\n' 'alice alice-bot shell-user' | USER=shell-user factory_redact)" \
    '<user> alice-bot shell-user' 'system identity and username boundary'
  t_eq "$(printf '%s\n' 'alice' | FACTORY_ME=alice factory_redact)" 'alice' 'public GitHub login stays intact'
  local path="/""home/o'neil/x"
  t_eq "$(printf "path '%s'\n" "$path" | factory_redact)" "path '~/x'" 'apostrophe stays within the username segment'
  local home="/""home/o'neil"
  t_eq "$(printf "path '%s', next\n" "$home" | factory_redact)" "path '~', next" 'closing apostrophe and comma stay visible'
}

t_main
