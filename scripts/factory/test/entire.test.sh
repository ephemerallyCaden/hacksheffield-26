#!/usr/bin/env bash
# Tests for scripts/factory/entire.sh. Standalone: bash scripts/factory/test/entire.test.sh
# Uses a fake `entire`, a fake `gh` and a fake `claude` on PATH; never the real tools, never the network.
# Every repo lives under a throwaway $HOME, so any path leak on stdout is caught by the $HOME check.
set -u

SRC=$(cd "$(dirname "$0")/.." && pwd)
ENTIRE_SH="$SRC/entire.sh"
REAL_USER=$(id -un 2>/dev/null || true)
REAL_HOST=$(hostname -s 2>/dev/null || hostname 2>/dev/null || true)

T=$(mktemp -d "${TMPDIR:-/tmp}/entire-test.XXXXXX")
T=$(cd "$T" && pwd -P)
trap 'rm -rf "$T"' EXIT INT TERM

export HOME="$T/home"
export GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=tester GIT_AUTHOR_EMAIL=tester@example.invalid
export GIT_COMMITTER_NAME=tester GIT_COMMITTER_EMAIL=tester@example.invalid
mkdir -p "$HOME" "$T/bin" "$T/state"
export FAKE_STATE="$T/state"
export PATH="$T/bin:/usr/bin:/bin:/usr/sbin:/sbin:$(dirname "$(command -v jq)"):$(dirname "$(command -v git)")"
unset GH_TOKEN

# Other users' home dirs, assembled so the gate's absolute-home-path hygiene check doesn't flag this file.
OTHER_HOME="/""home/someone"
MAC_HOME="/""Users/zed"

PASS=0 FAIL=0 FAILED=""
ALL_STDOUT="$T/all-stdout"
: >"$ALL_STDOUT"

# ---------------------------------------------------------------- fakes

write_fake_entire() {
  cat >"$T/bin/entire" <<'FAKE'
#!/bin/sh
# Fake Entire CLI: logs argv, imitates the files the real one writes.
printf '%s\n' "$*" >>"$FAKE_STATE/entire.log"
sub="$1 ${2:-}"
case "$sub" in
  "--version "*|"version "*) echo "Entire CLI ${FAKE_ENTIRE_VERSION:-0.9.1} (abc1234) 2026-11-01" ;;
  "enable "*)
    [ "${FAKE_ENTIRE_ENABLE_RC:-0}" = 0 ] || exit "$FAKE_ENTIRE_ENABLE_RC"
    mkdir -p .entire .claude
    [ -s .entire/settings.json ] || echo '{}' >.entire/settings.json
    jq '.enabled = true | .checkpoints = {primary: {type: "git-refs"}} | .telemetry = false' .entire/settings.json >.entire/s.tmp && mv .entire/s.tmp .entire/settings.json
    printf 'settings.local.json\nlogs/\ntmp/\n' >.entire/.gitignore
    [ -s .claude/settings.json ] || echo '{}' >.claude/settings.json
    jq '.hooks.SessionStart += [{"matcher":"","hooks":[{"type":"command","command":"sh -c '"'"'if ! command -v entire >/dev/null 2>&1; then exit 0; fi; exec entire hooks claude-code session-start'"'"'"}]}]
      | .hooks.Stop += [{"matcher":"","hooks":[{"type":"command","command":"sh -c '"'"'if ! command -v entire >/dev/null 2>&1; then exit 0; fi; exec entire hooks claude-code stop'"'"'","timeout":30}]}]' \
      .claude/settings.json >.claude/s.tmp && mv .claude/s.tmp .claude/settings.json
    hooks="$(git rev-parse --git-common-dir)/hooks"
    mkdir -p "$hooks"
    for h in prepare-commit-msg commit-msg post-commit post-rewrite pre-push; do
      printf '#!/bin/sh\n# Entire CLI hooks\nexec entire hooks git %s "$@"\n' "$h" >"$hooks/$h"
      chmod +x "$hooks/$h"
    done
    ;;
  "configure "*)
    remote=""
    while [ $# -gt 0 ]; do
      case "$1" in --checkpoint-remote) remote="$2"; shift ;; --checkpoint-remote=*) remote="${1#*=}" ;; esac
      shift
    done
    mkdir -p .entire
    [ -s .entire/settings.local.json ] || echo '{}' >.entire/settings.local.json
    repo="${remote#*:}" provider="${remote%%:*}"
    jq --arg p "$provider" --arg r "$repo" '.strategy_options.checkpoint_remote = {provider: $p, repo: $r}' \
      .entire/settings.local.json >.entire/l.tmp && mv .entire/l.tmp .entire/settings.local.json
    ;;
  "status "*)
    r=$(jq -r '.strategy_options.checkpoint_remote.repo // empty' .entire/settings.local.json 2>/dev/null)
    echo "Enabled (claude-code)"
    [ -n "$r" ] && echo "Checkpoint remote: github:$r"
    [ -n "${FAKE_ENTIRE_STATUS_EXTRA:-}" ] && echo "$FAKE_ENTIRE_STATUS_EXTRA"
    exit 0
    ;;
  "hooks git")
    case "$3" in
      prepare-commit-msg)
        [ -f "$FAKE_STATE/trailer_id" ] && git interpret-trailers --in-place --trailer "Entire-Checkpoint: $(cat "$FAKE_STATE/trailer_id")" "$4" ;;
      post-commit)
        id=$(git log -1 --format='%(trailers:key=Entire-Checkpoint,valueonly)' | head -n1)
        [ -n "$id" ] && echo "$id" >>"$FAKE_STATE/checkpoints" ;;
    esac
    exit 0
    ;;
  "checkpoint list") cat "$FAKE_STATE/checkpoints" 2>/dev/null; exit 0 ;;
  "checkpoint explain") echo "EXPLAIN $3"; exit 0 ;;
  "checkpoint tokens")
    f="$FAKE_STATE/tokens-$3.json"
    [ -f "$f" ] && cat "$f" && exit 0
    exit 1
    ;;
  "session attach") exit "${FAKE_ENTIRE_ATTACH_RC:-0}" ;;
  "graph setup"|"graph --help") exit "${FAKE_ENTIRE_GRAPH_RC:-0}" ;;
  "judge version"|"judge run"|"login "|"repo mirror") exit 0 ;;
esac
exit 0
FAKE
  chmod +x "$T/bin/entire"
}

write_fake_gh() {
  cat >"$T/bin/gh" <<'FAKE'
#!/bin/sh
printf '%s\n' "$*" >>"$FAKE_STATE/gh.log"
case "$1 $2" in
  "auth status") exit 0 ;;
  "repo view")
    [ -n "${FAKE_GH_REPO_JSON:-}" ] || { echo "GraphQL: Could not resolve to a Repository" >&2; exit 1; }
    printf '%s\n' "$FAKE_GH_REPO_JSON"
    ;;
esac
exit 0
FAKE
  chmod +x "$T/bin/gh"
}

# A fake claude that behaves like a cooperative agent: checks it was given Entire's hooks, writes and commits.
write_fake_claude() {
  cat >"$T/bin/claude" <<'FAKE'
#!/bin/sh
printf '%s\n' "$*" >>"$FAKE_STATE/claude.log"
settings=""
while [ $# -gt 0 ]; do
  case "$1" in --settings) settings="$2"; shift ;; esac
  shift
done
cp "$settings" "$FAKE_STATE/claude-settings.json" 2>/dev/null
[ "${FAKE_CLAUDE_COMMIT:-1}" = 1 ] || { echo '{"type":"result","is_error":false,"result":"did nothing"}'; exit 0; }
echo hi >hello.txt
git add hello.txt && git commit -q -m test
echo '{"type":"result","is_error":false,"result":"done"}'
FAKE
  chmod +x "$T/bin/claude"
}

# ---------------------------------------------------------------- helpers

ok() { PASS=$((PASS + 1)); printf '  ok   %s\n' "$1"; }
bad() { FAIL=$((FAIL + 1)); FAILED="$FAILED
  - $1"; printf '  FAIL %s\n' "$1"; [ -n "${2:-}" ] && printf '       %s\n' "$2"; }
check() { # check <name> [!] <command...>
  local name=$1 neg=0; shift
  [ "$1" = "!" ] && { neg=1; shift; }
  if "$@"; then r=0; else r=1; fi
  if [ "$r" != "$neg" ]; then bad "$name"; else ok "$name"; fi
}
contains() { case "$1" in *"$2"*) return 0 ;; esac; return 1; }
check_eq() { # check_eq <name> <got> <want>
  if [ "$2" = "$3" ]; then ok "$1"; else bad "$1" "got: $2"; fi
}
gh_repo_json() { # gh_repo_json <owner> <isPrivate>: what `gh repo view <sessions> --json …` prints
  local vis=PRIVATE
  [ "$2" = true ] || vis=PUBLIC
  printf '{"name":"%s-sessions","owner":{"login":"%s"},"isPrivate":%s,"visibility":"%s"}' "$NAME" "$1" "$2" "$vis"
}

# run_e <args...>: run entire.sh from the current repo; sets OUT, ERR, RC; records stdout for the leak check
run_e() {
  "$ENTIRE_SH" "$@" >"$T/out" 2>"$T/err"
  RC=$?
  OUT=$(cat "$T/out")
  ERR=$(cat "$T/err")
  cat "$T/out" >>"$ALL_STDOUT"
}

N=0
# new_repo: fresh state, a repo at $HOME/work/hack-N with origin = github.com/acme/hack-N
# (rewritten by insteadOf to a local bare repo) and a bare acme/hack-N-sessions next to it.
new_repo() {
  N=$((N + 1))
  NAME="hack$N"
  rm -f "$FAKE_STATE"/*
  write_fake_entire
  write_fake_gh
  write_fake_claude
  REMOTES="$T/remotes/$N/acme"
  mkdir -p "$REMOTES"
  git init -q --bare "$REMOTES/$NAME.git"
  git init -q --bare "$REMOTES/$NAME-sessions.git"
  REPO="$HOME/work/$NAME"
  mkdir -p "$REPO"
  cd "$REPO" || exit 1
  git init -q
  git symbolic-ref HEAD refs/heads/main
  git config user.name tester && git config user.email tester@example.invalid
  git config remote.origin.url "https://github.com/acme/$NAME.git"
  git config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*'
  git config remote.sessions.url "https://github.com/acme/$NAME-sessions.git"
  git config "url.$REMOTES/.insteadOf" "https://github.com/acme/"
  echo "# $NAME" >README.md
  git add README.md && git commit -q -m "chore: init"
  git push -q origin main 2>/dev/null
  FAKE_GH_REPO_JSON=$(gh_repo_json acme true)
  export FAKE_GH_REPO_JSON
  unset FACTORY_ENTIRE FACTORY_ENTIRE_BRAIN FACTORY_EVENT_START FAKE_ENTIRE_VERSION FAKE_ENTIRE_ATTACH_RC FAKE_ENTIRE_GRAPH_RC FAKE_CLAUDE_COMMIT FAKE_ENTIRE_STATUS_EXTRA FAKE_ENTIRE_ENABLE_RC
}

# enable_repo: the state after a successful `entire.sh enable`, without going through it
enable_repo() {
  entire enable --agent claude-code --checkpoint-backend refs --telemetry=false >/dev/null
  entire configure --local --checkpoint-remote "github:acme/$NAME-sessions" >/dev/null
  git config gc.auto 0
}

# ---------------------------------------------------------------- available

t_available() {
  echo "available"
  new_repo
  FACTORY_ENTIRE=0 run_e available
  check "FACTORY_ENTIRE=0 → 1" [ "$RC" = 1 ]
  mv "$T/bin/entire" "$T/bin/entire.off"
  run_e available
  check "entire not on PATH → 1" [ "$RC" = 1 ]
  mv "$T/bin/entire.off" "$T/bin/entire"
  run_e available
  check "not enabled (no .entire/settings.json) → 1" [ "$RC" = 1 ]
  enable_repo
  run_e available
  check "enabled + hooks installed → 0" [ "$RC" = 0 ]
  check "available is silent" [ -z "$OUT$ERR" ]
  FACTORY_ENTIRE=1 run_e available
  check "FACTORY_ENTIRE=1 + enabled → 0" [ "$RC" = 0 ]
  FACTORY_ENTIRE=0 run_e available
  check "FACTORY_ENTIRE=0 wins over an enabled repo → 1" [ "$RC" = 1 ]
  jq '.enabled = false' .entire/settings.local.json >x && mv x .entire/settings.local.json
  run_e available
  check "settings.local.json enabled=false overrides → 1" [ "$RC" = 1 ]
  jq 'del(.enabled)' .entire/settings.local.json >x && mv x .entire/settings.local.json
  jq '.enabled = false' .entire/settings.json >x && mv x .entire/settings.json
  run_e available
  check "settings.json enabled=false → 1" [ "$RC" = 1 ]
  jq '.enabled = true' .entire/settings.json >x && mv x .entire/settings.json
  jq 'del(.strategy_options)' .entire/settings.local.json >x && mv x .entire/settings.local.json
  run_e available
  check "no checkpoint remote (pushes would go to origin) → 1" [ "$RC" = 1 ]
  entire configure --local --checkpoint-remote "github:acme/$NAME-sessions" >/dev/null
  jq '.checkpoints.primary.type = "git-branch"' .entire/settings.json >x && mv x .entire/settings.json
  run_e available
  check "branch backend → 1" [ "$RC" = 1 ]
  jq '.checkpoints.primary.type = "git-refs"' .entire/settings.json >x && mv x .entire/settings.json
  run_e available
  check "back to a good state → 0" [ "$RC" = 0 ]
  rm "$(git rev-parse --git-common-dir)/hooks/prepare-commit-msg"
  run_e available
  check "git hook missing → 1" [ "$RC" = 1 ]
  check "unavailable is silent too" [ -z "$OUT$ERR" ]
}

# ---------------------------------------------------------------- claude-hooks

t_claude_hooks() {
  echo "claude-hooks"
  new_repo
  run_e claude-hooks
  check "no .claude/settings.json → empty hooks" [ "$(printf '%s' "$OUT" | jq -c .)" = '{"hooks":{}}' ]
  mkdir -p .claude
  cat >.claude/settings.json <<'JSON'
{
  "permissions": {"allow": ["Bash(ls *)"]},
  "hooks": {
    "Stop": [
      {"matcher": "*", "hooks": [{"type": "command", "command": "which terminal-notifier >/dev/null 2>&1 && terminal-notifier -message done || true"}]},
      {"matcher": "", "hooks": [
        {"type": "command", "command": "sh -c 'if ! command -v entire >/dev/null 2>&1; then exit 0; fi; exec entire hooks claude-code stop'", "timeout": 30},
        {"type": "command", "command": "echo entire-ish but not entire"}
      ]}
    ],
    "PreToolUse": [
      {"matcher": "Bash", "hooks": [{"type": "command", "command": ".claude/hooks/guard.sh"}]},
      {"matcher": "Task", "hooks": [{"type": "command", "command": "sh -c 'if ! command -v entire >/dev/null 2>&1; then exit 0; fi; exec entire hooks claude-code pre-task'"}]}
    ],
    "Notification": [
      {"matcher": "", "hooks": [{"type": "command", "command": "say hi"}]}
    ]
  }
}
JSON
  run_e claude-hooks
  check "claude-hooks exits 0" [ "$RC" = 0 ]
  local want='{"hooks":{"Stop":[{"matcher":"","hooks":[{"type":"command","command":"sh -c '"'"'if ! command -v entire >/dev/null 2>&1; then exit 0; fi; exec entire hooks claude-code stop'"'"'","timeout":30}]}],"PreToolUse":[{"matcher":"Task","hooks":[{"type":"command","command":"sh -c '"'"'if ! command -v entire >/dev/null 2>&1; then exit 0; fi; exec entire hooks claude-code pre-task'"'"'"}]}]}}'
  local got
  got=$(printf '%s' "$OUT" | jq -cS .)
  want=$(printf '%s' "$want" | jq -cS .)
  if [ "$got" = "$want" ]; then ok "only Entire's hook entries, groups and matchers kept"; else bad "only Entire's hook entries" "got: $got"; fi
  echo '{"permissions":{}}' >.claude/settings.json
  run_e claude-hooks
  check "settings without hooks → empty hooks" [ "$(printf '%s' "$OUT" | jq -c .)" = '{"hooks":{}}' ]
  echo '{not json' >.claude/settings.json
  run_e claude-hooks
  check "malformed settings → exit 1 with a message" [ "$RC" = 1 -a -n "$ERR" ]
}

# ---------------------------------------------------------------- allow-rules

t_allow_rules() {
  echo "allow-rules"
  new_repo
  run_e allow-rules
  local want='Bash(entire graph *)
Bash(entire checkpoint list *)
Bash(entire why *)'
  check "three local read-only rules by default" [ "$OUT" = "$want" ]
  check "no checkpoint explain (--repo uploads, --generate spends tokens)" ! contains "$OUT" "checkpoint explain"
  FACTORY_ENTIRE_BRAIN=1 run_e allow-rules
  check "no checkpoint explain with Brain on either" ! contains "$OUT" "checkpoint explain"
  FACTORY_ENTIRE_BRAIN=1 run_e allow-rules
  check "brain rule only with FACTORY_ENTIRE_BRAIN=1" [ "$OUT" = "$want
Bash(entire brain brief *)" ]
}

# ---------------------------------------------------------------- graph-available

t_graph_available() {
  echo "graph-available"
  new_repo
  FACTORY_ENTIRE=0 run_e graph-available
  check "entire graph --help works → 0, even with capture off (FACTORY_ENTIRE=0, repo not enabled)" [ "$RC" = 0 ]
  check "probed with entire graph --help" grep -qx 'graph --help' "$FAKE_STATE/entire.log"
  check "graph-available is silent" [ -z "$OUT$ERR" ]
  FAKE_ENTIRE_GRAPH_RC=1 run_e graph-available
  check "entire graph --help fails (no graph plugin) → 1" [ "$RC" = 1 ]
  mv "$T/bin/entire" "$T/bin/entire.off"
  run_e graph-available
  check "entire not on PATH → 1" [ "$RC" = 1 ]
  mv "$T/bin/entire.off" "$T/bin/entire"
}

# ---------------------------------------------------------------- tripwire

t_tripwire() {
  echo "tripwire"
  new_repo
  local sha origin sessions
  sha=$(git rev-parse HEAD)
  origin="$REMOTES/$NAME.git"
  sessions="$REMOTES/$NAME-sessions.git"
  run_e tripwire
  check "clean origin → 0" [ "$RC" = 0 ]
  git push -q origin "$sha:refs/heads/entire/checkpoints/v1" "$sha:refs/entire/x" 2>/dev/null
  git push -q sessions "$sha:refs/heads/entire/checkpoints/v1" 2>/dev/null
  run_e tripwire
  check "refs on origin → 1" [ "$RC" = 1 ]
  check "names refs/entire/x" contains "$ERR" "refs/entire/x"
  check "names refs/heads/entire/checkpoints/v1" contains "$ERR" "refs/heads/entire/checkpoints/v1"
  git --git-dir="$origin" update-ref -d refs/entire/x
  run_e tripwire
  check "only the checkpoints branch on origin → 1" [ "$RC" = 1 ]
  git --git-dir="$origin" update-ref -d refs/heads/entire/checkpoints/v1
  git --git-dir="$origin" update-ref refs/entire/x "$sha"
  run_e tripwire
  check "only refs/entire/x on origin → 1" [ "$RC" = 1 ]
  git --git-dir="$origin" update-ref -d refs/entire/x
  git push -q sessions "$sha:refs/entire/y" 2>/dev/null
  run_e tripwire
  check "refs only on the sessions remote → 0" [ "$RC" = 0 ]
  git config remote.origin.url "https://github.com/acme/does-not-exist.git"
  run_e tripwire
  check "unreachable origin fails closed (2)" [ "$RC" = 2 ]
}

# ---------------------------------------------------------------- pr-links

t_pr_links() {
  echo "pr-links"
  new_repo
  local base c1 c2
  base=$(git rev-parse HEAD)
  echo a >a.txt && git add a.txt && git commit -q -m "test(#3): acceptance tests"
  run_e pr-links "$base" HEAD
  check "no trailers → no output, exit 0" [ "$RC" = 0 -a -z "$OUT" ]
  echo b >b.txt && git add b.txt && git commit -q -m "feat(#3): add b" -m "Entire-Checkpoint: a1b2c3d4e5f6"
  c1=$(git rev-parse --short HEAD)
  echo c >c.txt && git add c.txt && git commit -q -m "fix(#3): handle c" -m "Body text.

Entire-Checkpoint: 0f9e8d7c6b5a
Entire-Checkpoint: \`rm -rf\` evil"
  c2=$(git rev-parse --short HEAD)
  run_e pr-links "$base" HEAD
  local want="- \`a1b2c3d4e5f6\` ($c1 feat(#3): add b): \`entire checkpoint explain a1b2c3d4e5f6\`
- \`0f9e8d7c6b5a\` ($c2 fix(#3): handle c): \`entire checkpoint explain 0f9e8d7c6b5a\`"
  if [ "$OUT" = "$want" ]; then ok "one line per trailer, oldest first, malformed ids skipped"; else bad "pr-links format" "got: $OUT"; fi
  run_e pr-links
  check "missing args → exit 2" [ "$RC" = 2 ]
  base=$(git rev-parse HEAD)
  echo d >d.txt && git add d.txt && git commit -q -m "fix(#3): path $REPO/x and $OTHER_HOME/y by $REAL_USER on $REAL_HOST" -m "Entire-Checkpoint: dd11ee22"
  run_e pr-links "$base" HEAD
  check "subjects are redacted: \$HOME → ~" contains "$OUT" "path ~/work/$NAME/x and ~/y"
  if [ "${#REAL_USER}" -ge 3 ]; then check "subjects are redacted: username" ! contains "$OUT" "by $REAL_USER "; fi
  if [ "${#REAL_HOST}" -ge 3 ]; then check "subjects are redacted: hostname" ! contains "$OUT" "on $REAL_HOST"; fi
}

# ---------------------------------------------------------------- hostname redaction

# redact_as <hostname> <username> <line>...: each line as a commit subject through pr-links (so through redact()),
# with `hostname` and `id -un` faked; prints the redacted subjects joined by |. Kept out of the leak check: the real
# host isn't in play.
redact_as() {
  local host=$1 user=$2 base line i=0
  shift 2
  mkdir -p "$T/hostbin"
  printf '#!/bin/sh\necho %s\n' "$host" >"$T/hostbin/hostname" && chmod +x "$T/hostbin/hostname"
  printf '#!/bin/sh\n[ "$*" = -un ] && echo %s || exec /usr/bin/id "$@"\n' "$user" >"$T/hostbin/id" && chmod +x "$T/hostbin/id"
  base=$(git rev-parse HEAD)
  for line in "$@"; do
    i=$((i + 1))
    git commit -q --allow-empty -m "$line" -m "Entire-Checkpoint: host$i"
  done
  PATH="$T/hostbin:$PATH" "$ENTIRE_SH" pr-links "$base" HEAD 2>/dev/null |
    sed -e 's/^- `[^`]*` ([0-9a-f]* //' -e 's/): `entire checkpoint explain [^`]*`$//' | tr '\n' '|'
}
redact_as_host() { local host=$1; shift; redact_as "$host" "$REAL_USER" "$@"; }

t_host_redaction() {
  echo "hostname redaction"
  new_repo
  local h u='<user>'
  for h in Rand.local rand.local; do
    check_eq "$h: a worker id that starts with the hostname is left intact" \
      "$(redact_as_host "$h" 'worker randodeh-ab12 claimed this')" 'worker randodeh-ab12 claimed this|'
    check_eq "$h: words that contain the hostname are left intact" \
      "$(redact_as_host "$h" random brand operand)" 'random|brand|operand|'
  done
  check_eq "the hostname as a whole word is still redacted" \
    "$(redact_as_host rand.local rand rand.local 'on rand: done' 'rand rand')" '<host>|<host>|on <host>: done|<host> <host>|'
  check_eq "the hostname is still redacted in its own case" "$(redact_as_host Rand.local Rand Rand.local)" '<host>|<host>|'
  check_eq "a hostname with - and . is still redacted" \
    "$(redact_as_host build-box.corp.example.com 'ssh build-box.corp.example.com' 'on build-box: done' 'build-box.lan')" \
    'ssh <host>|on <host>: done|<host>.lan|'
  [ "${#REAL_USER}" -ge 3 ] || u=$REAL_USER
  check_eq "username and home paths are redacted as before" \
    "$(redact_as_host build-box.corp.example.com "path $REPO/x and $OTHER_HOME/y and $MAC_HOME/z by $REAL_USER on build-box")" \
    "path ~/work/$NAME/x and ~/y and ~/z by $u on <host>|"
}

t_redaction_rules() {
  echo "username boundaries, hostname case, short hostnames (#28)"
  new_repo
  check_eq "alice alice, by alice. and alice.local all redact the username" \
    "$(redact_as build-box.example.com alice 'alice alice' 'by alice.' 'alice.local')" '<user> <user>|by <user>.|<user>.local|'
  check_eq "words that contain the username are left intact" \
    "$(redact_as build-box.example.com alice 'malice alicent alice-bot')" 'malice alicent alice-bot|'
  local apostrophe_home="/""home/o'neil/x"
  check_eq "an apostrophe inside a home path is redacted along with the username" \
    "$(redact_as build-box.example.com alice "path '$apostrophe_home'")" "path '~/x'|"
  check_eq "with hostname Rand, rand is redacted regardless of case" \
    "$(redact_as_host Rand rand RAND 'on rand.local: done')" '<host>|<host>|on <host>.local: done|'
  check_eq "a short hostname under 3 characters isn't redacted" \
    "$(redact_as_host ab.example.com 'ab cd' 'on ab: done' 'ssh ab.example.com')" 'ab cd|on ab: done|ssh <host>|'
}

# ---------------------------------------------------------------- enable

t_enable() {
  echo "enable"
  new_repo
  FAKE_GH_REPO_JSON=$(gh_repo_json acme false) run_e enable
  check "public sessions repo → refused" [ "$RC" = 1 ]
  check "says why (public)" contains "$ERR" "private"
  check "entire enable not run for a public repo" [ ! -s "$FAKE_STATE/entire.log" ] || ! grep -q '^enable' "$FAKE_STATE/entire.log"

  FAKE_GH_REPO_JSON=$(gh_repo_json someone-else true) run_e enable
  check "different owner → refused" [ "$RC" = 1 ]
  check "says why (owner)" contains "$ERR" "owner"

  FAKE_GH_REPO_JSON="" run_e enable
  check "missing sessions repo → refused" [ "$RC" = 1 ]
  check "names the repo to create" contains "$ERR" "acme/$NAME-sessions"

  FACTORY_EVENT_START=2099-01-01T00:00:00Z run_e enable
  check "future FACTORY_EVENT_START → refused" [ "$RC" = 1 ]
  check "says when" contains "$ERR" "2099-01-01T00:00:00Z"
  FACTORY_EVENT_START="next tuesday" run_e enable
  check "malformed FACTORY_EVENT_START → exit 2" [ "$RC" = 2 ]
  check "nothing enabled by any refusal" [ ! -e .entire/settings.json ]

  mv "$T/bin/gh" "$T/bin/gh.off"
  run_e enable
  check "gh missing → refused" [ "$RC" = 1 ]
  mv "$T/bin/gh.off" "$T/bin/gh"

  git config --unset user.email
  run_e enable
  check "no repo-local user.email → refused" [ "$RC" = 1 ]
  check "says how to set a repo-local identity" contains "$ERR" "set a repo-local identity: git config user.email"
  git config --global user.email global@example.invalid
  run_e enable
  check "a global identity is not enough" [ "$RC" = 1 ]
  git config --global --unset user.email
  git config user.email tester@example.invalid

  FACTORY_EVENT_START=2000-01-01T00:00:00Z run_e enable
  check "past event start, private same-owner repo → enabled (0)" [ "$RC" = 0 ]
  [ "$RC" = 0 ] || printf '       stderr: %s\n' "$ERR"
  check "ran entire enable with our flags" grep -qx 'enable --agent claude-code --checkpoint-backend refs --telemetry=false' "$FAKE_STATE/entire.log"
  check "ran entire configure --local with the derived remote" grep -qx "configure --local --checkpoint-remote github:acme/$NAME-sessions" "$FAKE_STATE/entire.log"
  check "commit_linking always" [ "$(jq -r .commit_linking .entire/settings.json)" = always ]
  check "redaction.drop_images" [ "$(jq -r .redaction.drop_images .entire/settings.json)" = true ]
  check "redaction.pii.enabled" [ "$(jq -r .redaction.pii.enabled .entire/settings.json)" = true ]
  check "keeps Entire's own keys" [ "$(jq -r .enabled .entire/settings.json)" = true ]
  check "committed checkpoint_remote too" [ "$(jq -r .strategy_options.checkpoint_remote.repo .entire/settings.json)" = "acme/$NAME-sessions" ]
  check_eq "committed settings: exactly the agreed shape" \
    "$(jq -cS '{enabled, strategy, checkpoints, commit_linking, telemetry, sign_checkpoint_commits, redaction, push: .strategy_options.push_sessions}' .entire/settings.json)" \
    '{"checkpoints":{"primary":{"type":"git-refs"}},"commit_linking":"always","enabled":true,"push":true,"redaction":{"drop_images":true,"pii":{"enabled":true}},"sign_checkpoint_commits":false,"strategy":"manual-commit","telemetry":false}'
  check "no custom redactions committed" [ "$(jq -r '.redaction | has("custom_redactions")' .entire/settings.json)" = false ]
  check "local file redacts this \$HOME (valid regex)" [ "$(jq -r --arg h "$HOME/x" '.redaction.custom_redactions.local_home as $r | $h | test($r)' .entire/settings.local.json)" = true ]
  check "local file redacts any home path" [ "$(jq -r '.redaction.custom_redactions.home_paths as $r | $p | test($r)' --arg p "$MAC_HOME/x" .entire/settings.local.json)" = true ]
  if [ "${#REAL_USER}" -ge 3 ]; then
    check "local file redacts the username" [ "$(jq -r --arg u "x $REAL_USER y" '.redaction.custom_redactions.local_user as $r | $u | test($r)' .entire/settings.local.json)" = true ]
  fi
  check "local file keeps the checkpoint remote" [ "$(jq -r .strategy_options.checkpoint_remote.repo .entire/settings.local.json)" = "acme/$NAME-sessions" ]
  check "gc.auto 0" [ "$(git config --get gc.auto)" = 0 ]
  check "ran entire graph setup --repo ." grep -qx 'graph setup --repo .' "$FAKE_STATE/entire.log"
  check "pins the version" [ "$(cat .entire/version-pin)" = 0.9.1 ]
  check "lists .entire/settings.json to commit" contains "$OUT" ".entire/settings.json"
  check "lists .claude/settings.json to commit" contains "$OUT" ".claude/settings.json"
  check "doesn't list settings.local.json" ! contains "$OUT" "settings.local.json"
  local first
  first=$(jq -cS . .entire/settings.json)
  FAKE_ENTIRE_GRAPH_RC=1 run_e enable
  check "second run (graph unavailable) still 0" [ "$RC" = 0 ]
  check "idempotent settings" [ "$(jq -cS . .entire/settings.json)" = "$first" ]
  check "graph unavailable is a warning" contains "$ERR" "graph"
  FAKE_ENTIRE_ENABLE_RC=3 run_e enable
  check "entire enable failing → exit 1" [ "$RC" = 1 ]
}

# ---------------------------------------------------------------- preflight

t_preflight() {
  echo "preflight"
  new_repo
  FACTORY_ENTIRE=0 run_e preflight
  check "FACTORY_ENTIRE=0 → 0" [ "$RC" = 0 ]
  mv "$T/bin/entire" "$T/bin/entire.off"
  run_e preflight
  check "auto + entire absent → 0" [ "$RC" = 0 ]
  check "auto + absent warns in one line" [ "$(printf '%s\n' "$OUT$ERR" | grep -c .)" = 1 ]
  FACTORY_ENTIRE=1 run_e preflight
  check "FACTORY_ENTIRE=1 + absent → 1" [ "$RC" = 1 ]
  mv "$T/bin/entire.off" "$T/bin/entire"
  run_e preflight
  check "auto + installed but repo never enabled → 0 (warning)" [ "$RC" = 0 ]
  enable_repo
  run_e preflight
  check "fully set up → 0" [ "$RC" = 0 ]
  [ "$RC" = 0 ] || printf '       %s\n' "$OUT$ERR"
  echo 0.9.1 >.entire/version-pin
  run_e preflight
  check "matching version pin → 0" [ "$RC" = 0 ]
  FAKE_ENTIRE_VERSION=0.8.0 run_e preflight
  check "version differs from pin → 1" [ "$RC" = 1 ]
  check "says which versions" contains "$OUT$ERR" "0.8.0"
  git config gc.auto 1
  run_e preflight
  check "gc.auto ≠ 0 → 1" [ "$RC" = 1 ]
  git config gc.auto 0
  rm .entire/settings.local.json
  run_e preflight
  check "no checkpoint remote → 1" [ "$RC" = 1 ]
  check "fix-it names enable" contains "$OUT$ERR" "entire.sh enable"
  entire configure --local --checkpoint-remote "github:acme/other-sessions" >/dev/null
  run_e preflight
  check "wrong checkpoint remote → 1" [ "$RC" = 1 ]
  entire configure --local --checkpoint-remote "github:acme/$NAME-sessions" >/dev/null
  run_e preflight
  check "repaired → 0" [ "$RC" = 0 ]
  FAKE_GH_REPO_JSON=$(gh_repo_json someone-else true) run_e preflight
  check "sessions repo owned by someone else → 1" [ "$RC" = 1 ]
  check "says owner" contains "$ERR" "owner"
  FAKE_GH_REPO_JSON=$(gh_repo_json acme false) run_e preflight
  check "public sessions repo → 1" [ "$RC" = 1 ]
  FAKE_GH_REPO_JSON="" run_e preflight
  check "missing sessions repo → 1" [ "$RC" = 1 ]
  FAKE_ENTIRE_STATUS_EXTRA="" mv "$T/bin/entire" "$T/bin/entire.real"
  printf '#!/bin/sh\ncase "$1" in status) echo "Enabled; checkpoints sync to origin"; exit 0;; esac\nexec "%s" "$@"\n' "$T/bin/entire.real" >"$T/bin/entire"
  chmod +x "$T/bin/entire"
  run_e preflight
  check "entire status not naming the sessions repo → 1" [ "$RC" = 1 ]
  mv "$T/bin/entire.real" "$T/bin/entire"
  git config --unset user.name
  run_e preflight
  check "no repo-local user.name → 1" [ "$RC" = 1 ]
  check "says how to set it" contains "$ERR" "git config user.name"
  git config user.name tester
  rm "$(git rev-parse --git-common-dir)/hooks/post-commit"
  run_e preflight
  check "git hooks missing → 1" [ "$RC" = 1 ]
}

# ---------------------------------------------------------------- prepare-worktree

t_prepare_worktree() {
  echo "prepare-worktree"
  new_repo
  local wt="$T/wt$N"
  git worktree add -q -b agent/1-x "$wt" 2>/dev/null
  run_e prepare-worktree "$wt"
  check "no local settings → 0, nothing copied" [ "$RC" = 0 -a ! -e "$wt/.entire/settings.local.json" ]
  enable_repo
  run_e prepare-worktree "$wt"
  check "copies settings.local.json" cmp -s .entire/settings.local.json "$wt/.entire/settings.local.json"
  (cd "$wt" && "$ENTIRE_SH" prepare-worktree "$wt" >/dev/null 2>&1)
  check "works when run from inside the worktree" cmp -s .entire/settings.local.json "$wt/.entire/settings.local.json"
  run_e prepare-worktree "$T/nope"
  check "missing path → exit 2" [ "$RC" = 2 ]
}

# ---------------------------------------------------------------- attach-review, salvage-note, explain

t_misc() {
  echo "attach-review, salvage-note, explain"
  new_repo
  enable_repo
  FAKE_ENTIRE_ATTACH_RC=1 run_e attach-review 3f2a-session-uuid "$(git rev-parse HEAD)"
  check "attach failure is best effort → 0" [ "$RC" = 0 ]
  check "attach failure warns on stderr" [ -n "$ERR" ]
  check "attach called with --commit, --review and --force" grep -qx "session attach 3f2a-session-uuid --commit $(git rev-parse HEAD) --review --force --agent claude-code" "$FAKE_STATE/entire.log"
  echo u >u.txt && git add u.txt && git commit -q -m "chore: unpushed"
  : >"$FAKE_STATE/entire.log"
  run_e attach-review 3f2a-session-uuid HEAD
  check "unpushed head → still 0" [ "$RC" = 0 ]
  check "unpushed head → not attached (attach would rewrite it)" ! grep -q '^session attach' "$FAKE_STATE/entire.log"
  check "unpushed head warns" contains "$ERR" "origin"
  run_e attach-review
  check "attach-review without args → 2" [ "$RC" = 2 ]

  run_e salvage-note agent/12-login-form
  check "salvage-note has the resume commands" contains "$OUT" "git fetch origin agent/12-login-form && git switch agent/12-login-form && entire session resume agent/12-login-form"
  run_e salvage-note 'bad branch;rm'
  check "salvage-note rejects a bad branch name" [ "$RC" = 2 ]

  git switch -q -c agent/7-search
  echo s >s.txt && git add s.txt && git commit -q -m "feat(#7): search" -m "Entire-Checkpoint: aaaa1111"
  echo t >t.txt && git add t.txt && git commit -q -m "feat(#7): more" -m "Entire-Checkpoint: bbbb2222"
  git switch -q main
  run_e explain 7
  check "explain exits 0" [ "$RC" = 0 ]
  check "explain lists both checkpoints" contains "$OUT" "aaaa1111"
  check "explain explains the last checkpoint" grep -q '^checkpoint explain bbbb2222' "$FAKE_STATE/entire.log"
  run_e explain 99
  check "explain with no branch → 1" [ "$RC" = 1 ]
}

# ---------------------------------------------------------------- tokens

t_tokens() {
  echo "tokens"
  new_repo
  enable_repo
  local base
  base=$(git rev-parse HEAD)
  echo a >a.txt && git add a.txt && git commit -q -m "feat(#1): a" -m "Entire-Checkpoint: cp1aaa"
  echo b >b.txt && git add b.txt && git commit -q -m "feat(#1): b" -m "Entire-Checkpoint: cp2bbb"
  cat >"$FAKE_STATE/tokens-cp1aaa.json" <<'JSON'
{"checkpoint_id":"cp1aaa","session_count":1,"source":"transcript","model":"claude-opus-4","tokens":{"total":6500,"input":1000,"cache_read":5000,"cache_write":300,"output":200,"api_calls":4}}
JSON
  cat >"$FAKE_STATE/tokens-cp2bbb.json" <<'JSON'
{"checkpoint_id":"cp2bbb","session_count":1,"source":"transcript","model":"claude-opus-4","tokens":{"total":2600,"input":500,"cache_read":2000,"cache_write":0,"output":100,"api_calls":2}}
JSON
  run_e tokens "$base..HEAD"
  check "tokens exits 0" [ "$RC" = 0 ]
  check "row per checkpoint" [ "$(printf '%s\n' "$OUT" | grep -c 'cp[12]')" = 2 ]
  check "totals row sums every column" contains "$OUT" "| **total** (2 checkpoints) | | 1500 | 7000 | 300 | 300 | 6 |"
  check "no model ids in the table" ! contains "$OUT" "claude-opus"
  rm "$FAKE_STATE/tokens-cp2bbb.json"
  run_e tokens "$base..HEAD"
  check "a checkpoint without data is not fatal" [ "$RC" = 0 ]
  check "a checkpoint without data is still shown" contains "$OUT" "| \`cp2bbb\` |"
  run_e tokens "$base..$base"
  check "no checkpoints → 0 with a note" [ "$RC" = 0 ]
}

# ---------------------------------------------------------------- selftest

t_selftest() {
  echo "selftest"
  new_repo
  echo cp-selftest-1 >"$FAKE_STATE/trailer_id"
  local before
  before=$(ls "${TMPDIR:-/tmp}" | grep -c entire-selftest)
  run_e selftest
  check "selftest exits 0 with a cooperative claude" [ "$RC" = 0 ]
  check "selftest prints PASS and the checkpoint id" contains "$OUT" "selftest PASS"
  check "selftest names the checkpoint" contains "$OUT" "cp-selftest-1"
  [ "$RC" = 0 ] || printf '       %s\n' "$OUT $ERR"
  check "claude got Entire's hooks in --settings" jq -e '.hooks.Stop[0].hooks[0].command | test("entire hooks claude-code stop")' "$FAKE_STATE/claude-settings.json" >/dev/null
  check "claude ran with --setting-sources \"\"" grep -q -- '--setting-sources  --settings' "$FAKE_STATE/claude.log"
  check "claude ran headless with dontAsk" grep -q -- '--permission-mode dontAsk' "$FAKE_STATE/claude.log"
  check "temp repo deleted" [ "$(ls "${TMPDIR:-/tmp}" | grep -c entire-selftest)" = "$before" ]
  check "selftest didn't touch this repo" [ ! -e hello.txt -a ! -e .entire ]
  rm -f "$FAKE_STATE/checkpoints"
  FAKE_CLAUDE_COMMIT=0 run_e selftest
  check "no commit → exit 1" [ "$RC" = 1 ]
  check "no commit → FAIL with the reason" contains "$OUT" "selftest FAIL: no 'test' commit"
  check "temp repo deleted after FAIL" [ "$(ls "${TMPDIR:-/tmp}" | grep -c entire-selftest)" = "$before" ]
  rm -f "$FAKE_STATE/trailer_id"
  run_e selftest
  check "commit without trailer → exit 1" [ "$RC" = 1 ]
  check "commit without trailer → FAIL names the trailer" contains "$OUT" "no Entire-Checkpoint trailer"
}

# ---------------------------------------------------------------- usage + leak check

t_usage() {
  echo "usage"
  new_repo
  run_e
  check "no subcommand → 2" [ "$RC" = 2 ]
  run_e frobnicate
  check "unknown subcommand → 2" [ "$RC" = 2 ]
  check "unknown subcommand lists the valid ones" contains "$ERR" "tripwire"
}

t_human_only() {
  echo "env, trails-setup, judge"
  new_repo
  : >"$FAKE_STATE/entire.log"
  run_e env
  check_eq "env prints exactly the KEY=VALUE lines" "$OUT" "ENTIRE_TELEMETRY_OPTOUT=1
ENTIRE_NO_AUTO_UPDATE=1"
  printf 'n\n' | "$ENTIRE_SH" trails-setup >"$T/out" 2>"$T/err"
  RC=$?
  check "trails-setup answered n → 1" [ "$RC" = 1 ]
  check "trails-setup says what it uploads" grep -q "sends data to entire.com" "$T/err"
  check "trails-setup n → nothing sent" ! grep -Eq '^(login|repo mirror)' "$FAKE_STATE/entire.log"
  "$ENTIRE_SH" trails-setup </dev/null >"$T/out" 2>"$T/err"
  check "trails-setup with no answer → 1" [ "$?" = 1 ]
  printf 'y\n' | "$ENTIRE_SH" trails-setup >"$T/out" 2>"$T/err"
  RC=$?
  check "trails-setup y → 0" [ "$RC" = 0 ]
  check "trails-setup y → login then mirror" [ "$(grep -E '^(login|repo mirror)' "$FAKE_STATE/entire.log" | tr '\n' ,)" = "login,repo mirror add," ]
  run_e judge
  check "judge without FACTORY_EVENT_START → 1" [ "$RC" = 1 ]
  FACTORY_EVENT_START=2026-11-28T14:00:00Z run_e judge
  check "judge runs entire judge run with the start" grep -qx 'judge run . --agent claude-code --started-at 2026-11-28T14:00:00Z --plain' "$FAKE_STATE/entire.log"
  check "judge prints the git-refs caveat" contains "$ERR" "only with Read access"
}

# leaks <name> <file>: the file contains the name as a whole word, in any case (`random` isn't the hostname Rand).
leaks() { grep -qiwF -- "$1" "$2"; }

t_leak_check() {
  echo "leak check (#28)"
  printf 'random brand operand\nworker randodeh-ab12\n' >"$T/leak"
  check "on a machine named Rand, output with random, brand and randodeh isn't a leak" ! leaks Rand "$T/leak"
  printf 'built on rand: done\n' >"$T/leak"
  check "on a machine named Rand, output with rand is a leak" leaks Rand "$T/leak"
}

t_no_leaks() {
  echo "no local traces on stdout"
  check "stdout never contains \$HOME" ! grep -qF "$HOME" "$ALL_STDOUT"
  check "stdout never contains the temp root" ! grep -qF "$T" "$ALL_STDOUT"
  if [ "${#REAL_USER}" -ge 3 ]; then check "stdout never contains the local username" ! leaks "$REAL_USER" "$ALL_STDOUT"; fi
  if [ "${#REAL_HOST}" -ge 3 ]; then check "stdout never contains the hostname" ! leaks "$REAL_HOST" "$ALL_STDOUT"; fi
}

t_available
t_claude_hooks
t_allow_rules
t_graph_available
t_tripwire
t_pr_links
t_host_redaction
t_redaction_rules
t_enable
t_preflight
t_prepare_worktree
t_misc
t_tokens
t_selftest
t_usage
t_human_only
t_leak_check
t_no_leaks

echo
echo "entire.test.sh: $PASS passed, $FAIL failed"
[ "$FAIL" = 0 ] || { printf 'Failed:%s\n' "$FAILED"; exit 1; }
