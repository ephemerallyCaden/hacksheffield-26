#!/usr/bin/env bash
# Entire (entire.io) integration for the factory: session capture, checkpoint links, the privacy tripwire.
# Usage: scripts/factory/entire.sh <subcommand> [args]. Guide: docs/entire.md.
# Exit codes: 0 ok · 1 problem or refusal (message on stderr says how to fix it) · 2 usage or config error.
# Nothing written to stdout contains home paths, the hostname or the local username (C7): main() pipes
# every human-facing subcommand through redact().
# Only `trails-setup` sends anything to entire.com, and only after a human types y. The runner never calls it.
# Bash 3.2, BSD and GNU userland. CLI shapes: entireio/cli v0.13.5 (`<cmd> --help` is authoritative).
set -u

# shellcheck source=config.sh
. "$(dirname "$0")/config.sh" || exit 2

: "${FACTORY_ENTIRE_BRAIN:=0}"          # 1: agents may call `entire brain brief` (opt-in, after hour ~8)
: "${FACTORY_EVENT_START:=}"            # ISO-8601 UTC, e.g. 2026-11-28T14:00:00Z; `enable` refuses before it
: "${FACTORY_ENTIRE_SELFTEST_SECONDS:=300}"

# git-refs (one ref per checkpoint under refs/entire/), never the legacy branch, which `git push --all` publishes.
ENTIRE_BACKEND=refs
# Exported for every entire call here, and printed by `env` for the runner and agents.
ENTIRE_ENV="ENTIRE_TELEMETRY_OPTOUT=1 ENTIRE_NO_AUTO_UPDATE=1"
# shellcheck disable=SC2086 # word-split on purpose: KEY=VALUE pairs
export $ENTIRE_ENV GIT_TERMINAL_PROMPT=0   # GIT_TERMINAL_PROMPT=0: Entire never prompts

ENTIRE_HOOK_MARKER="Entire CLI hooks"
ENTIRE_GIT_HOOKS="prepare-commit-msg post-commit pre-push"
HOME_PATH_RE='/(Users|home)/[A-Za-z0-9._-]+'

err() { printf 'entire: %s\n' "$*" >&2; }
die() { err "$*"; exit 1; }
usage_die() { err "$*"; exit 2; }
has_entire() { command -v entire >/dev/null 2>&1; }

# ---------------------------------------------------------------- redaction (C7)

_re_escape() { printf '%s' "$1" | sed -e 's/[]\/$*.^|[+?(){}#]/\\&/g'; }

# This machine's identity, as used by redact() and local_identity_redactions(). Names shorter than 3
# characters are left alone: replacing them would mangle ordinary words.
LOCAL_USER=$(id -un 2>/dev/null || true)
LOCAL_HOST=$(hostname 2>/dev/null || true)
[ "${#LOCAL_USER}" -ge 3 ] || LOCAL_USER=""
[ "${#LOCAL_HOST}" -ge 3 ] || LOCAL_HOST=""

# redact: stdin → stdout with $HOME → ~, any /Users/<x> or /home/<x> → ~, hostname → <host>, username → <user>.
redact() {
  local args=(-E) h rule
  [ -n "${HOME:-}" ] && [ "$HOME" != / ] && args+=(-e "s#$(_re_escape "$HOME")#~#g")
  args+=(-e "s#$HOME_PATH_RE#~#g")
  if [ -n "$LOCAL_HOST" ]; then
    for h in "$LOCAL_HOST" "${LOCAL_HOST%%.*}"; do
      rule="s#(^|[^[:alnum:]_-])$(_re_escape "$h")([^[:alnum:]_-]|$)#\\1<host>\\2#g"
      # Each rule runs twice: sed -E has no lookaround, so a match eats the separator the next one needs ("rand rand").
      args+=(-e "$rule" -e "$rule")
    done
  fi
  [ -n "$LOCAL_USER" ] && args+=(-e "s#(^|[^[:alnum:]_.-])$(_re_escape "$LOCAL_USER")([^[:alnum:]_.-]|$)#\\1<user>\\2#g")
  sed "${args[@]}"
}

# ---------------------------------------------------------------- repo facts

# origin_slug: owner/repo of origin, from the configured URL (not insteadOf-rewritten). Fails for non-GitHub.
origin_slug() {
  local url slug
  url=$(git -C "$FACTORY_ROOT" config --get remote.origin.url) || return 1
  url=${url%/}
  slug=$(printf '%s\n' "$url" | sed -E -n \
    -e 's#^(https?://([^@/]+@)?github\.com/|ssh://git@github\.com(:[0-9]+)?/|git@github\.com:)([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)$#\4#p')
  slug=${slug%.git}
  case "$slug" in */*) printf '%s\n' "$slug" ;; *) return 1 ;; esac
}

lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }

# Checkpoint commits use the git identity, so it must be a deliberate repo-local one, never the global one.
local_identity_problem() {
  local k
  for k in user.name user.email; do
    [ -n "$(git -C "$FACTORY_ROOT" config --local --get "$k" 2>/dev/null)" ] ||
      { echo "no repo-local $k. Fix: set a repo-local identity: git config $k <you> (in this repo, not --global)"; return 0; }
  done
  return 1
}

# sessions_repo_problem <slug>: why the sessions repo is unsafe (missing, other owner, public), or fail if it's fine.
sessions_repo_problem() {
  local sessions=$1 owner=${1%%/*} info real_owner
  info=$(gh repo view "$sessions" --json owner,isPrivate,visibility 2>/dev/null) ||
    { echo "can't see $sessions (checkpoints go there). Fix: gh repo create $sessions --private, then re-run"; return 0; }
  real_owner=$(printf '%s' "$info" | jq -r '.owner.login // empty')
  [ "$(lower "$real_owner")" = "$(lower "$owner")" ] ||
    { echo "$sessions belongs to owner '$real_owner', not '$owner'; Entire would ignore it and push transcripts to public origin. Fix: create $sessions under $owner"; return 0; }
  [ "$(printf '%s' "$info" | jq -r '.isPrivate')" = true ] ||
    { echo "$sessions is not private, and transcripts go there. Fix: gh repo edit $sessions --visibility private --accept-visibility-change-consequences"; return 0; }
  return 1
}

# jq_edit <file> <jq args...>: rewrite a JSON file in place; the file is untouched if jq fails.
jq_edit() {
  local f=$1 tmp="$1.tmp.$$"
  shift
  jq "$@" "$f" >"$tmp" && mv "$tmp" "$f" || { rm -f "$tmp"; return 1; }
}

# The one way this script runs `entire enable` (kickoff, teammates and the selftest).
entire_enable() { entire enable --agent claude-code --checkpoint-backend "$ENTIRE_BACKEND" --telemetry=false </dev/null; }

# entire_here <args...>: entire in the repo root, never reading stdin (so it never prompts).
entire_here() { (cd "$FACTORY_ROOT" && entire "$@" </dev/null); }

git_hooks_installed() {
  local dir h
  dir=$(git -C "$FACTORY_ROOT" rev-parse --path-format=absolute --git-path hooks) || return 1
  for h in $ENTIRE_GIT_HOOKS; do
    grep -qF "$ENTIRE_HOOK_MARKER" "$dir/$h" 2>/dev/null || return 1
  done
}

# repo_problems: one line per reason Entire isn't safe to use in this clone; no output = ready.
# `available` needs it silent, `preflight` prints it. Checked: enabled, git hooks, git-refs backend, and
# the checkpoint remote being origin's <repo>-sessions (otherwise pushes send transcripts to origin).
repo_problems() {
  local p="$FACTORY_ROOT/.entire/settings.json" l="$FACTORY_ROOT/.entire/settings.local.json" fields slug
  [ -f "$p" ] || { echo ".entire/settings.json is missing. Fix: scripts/factory/entire.sh enable"; return 0; }
  [ -f "$l" ] || l=/dev/null
  fields=$(jq -rs '(.[0] * (.[1] // {}))
      | [ (.enabled == true),
          (.checkpoints.primary.type // "git-branch"),
          (.strategy_options.checkpoint_remote | if type == "object" and .provider == "github" then .repo // "" else "" end) ]
      | map(tostring | ascii_downcase) | join(" ")' "$p" "$l" 2>/dev/null) ||
    { echo ".entire/settings.json or settings.local.json isn't valid JSON. Fix: repair it, or re-run scripts/factory/entire.sh enable"; return 0; }
  set -- $fields
  [ "$1" = true ] || echo ".entire/settings.json doesn't have enabled: true. Fix: scripts/factory/entire.sh enable"
  git_hooks_installed || echo "Entire's git hooks aren't installed in this clone. Fix: scripts/factory/entire.sh enable"
  [ "$2" = git-refs ] || echo "the checkpoint backend is $2, not git-refs (the branch backend is published by git push --all). Fix: scripts/factory/entire.sh enable"
  if slug=$(origin_slug); then
    [ "${3:-}" = "$(lower "$slug-sessions")" ] ||
      echo "the checkpoint remote is '${3:-unset}', not $slug-sessions, so pushes would send transcripts to public origin. Fix: scripts/factory/entire.sh enable"
  else
    echo "origin is not a GitHub repo URL, so the sessions repo can't be derived. Fix: git remote set-url origin https://github.com/<owner>/<repo>.git"
  fi
  return 0
}

entire_version() {
  entire version </dev/null 2>/dev/null | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+[-+.A-Za-z0-9]*' | head -n1
}

# iso_digits <ISO-8601 UTC>: YYYYMMDDHHMMSS, or fail on anything but YYYY-MM-DDTHH:MM[:SS]Z
iso_digits() {
  printf '%s\n' "$1" | grep -Eq '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?Z$' || return 1
  local d
  d=$(printf '%s' "$1" | tr -dc '0-9')
  [ "${#d}" = 12 ] && d="${d}00"
  printf '%s\n' "$d"
}

# checkpoint_rows <rev-range...>: "<id>\t<short sha>\t<subject>" per Entire-Checkpoint trailer, oldest first.
checkpoint_rows() {
  git -C "$FACTORY_ROOT" log --reverse \
    --format='%h%x1f%s%x1f%(trailers:key=Entire-Checkpoint,valueonly,separator=%x2C)' "$@" |
    awk 'BEGIN { FS = "\037" }
      { n = split($3, ids, ","); subj = $2; gsub(/[`\t]/, "", subj)
        for (i = 1; i <= n; i++) { id = ids[i]; gsub(/^[ \t]+|[ \t]+$/, "", id)
          if (id ~ /^[A-Za-z0-9][A-Za-z0-9_-]*$/) printf "%s\t%s\t%s\n", id, $1, subj } }'
}

need_commit() { git -C "$FACTORY_ROOT" rev-parse --verify -q "$1^{commit}" >/dev/null || usage_die "not a commit: $1"; }

# ---------------------------------------------------------------- subcommands

cmd_available() {
  [ "$FACTORY_ENTIRE" = 0 ] && return 1
  has_entire || return 1
  [ -z "$(repo_problems)" ]
}

cmd_allow_rules() {
  # No `entire checkpoint explain *`: its --repo reaches entire.com and --generate spends tokens, and a
  # prefix rule can't exclude flags. Humans use `entire.sh explain`.
  printf '%s\n' 'Bash(entire graph *)' 'Bash(entire checkpoint list *)' 'Bash(entire why *)'
  [ "$FACTORY_ENTIRE_BRAIN" = 1 ] && printf '%s\n' 'Bash(entire brain brief *)'
  return 0
}

# The code map works on this machine, whether or not sessions are captured (FACTORY_ENTIRE_GRAPH=auto, lib.sh).
cmd_graph_available() { has_entire && entire graph --help </dev/null >/dev/null 2>&1; }

# Entire's Claude hook entries (command runs `entire hooks …`), keeping their matcher groups.
cmd_claude_hooks() {
  local f="$FACTORY_ROOT/.claude/settings.json"
  [ -f "$f" ] || { echo '{"hooks":{}}'; return 0; }
  jq -c '{hooks: ((.hooks // {})
      | with_entries(.value |= [ .[]? | .hooks = [ .hooks[]? | select((.command // "") | test("(^|[\\s;&|(\"'"'"'])entire hooks ")) ]
                                       | select(.hooks | length > 0) ])
      | with_entries(select(.value | length > 0)))}' "$f" 2>/dev/null ||
    die ".claude/settings.json is not valid JSON. Fix: jq . .claude/settings.json, repair it, re-run"
}

cmd_prepare_worktree() {
  [ $# = 1 ] || usage_die "usage: entire.sh prepare-worktree <path>"
  [ -d "$1" ] || usage_die "prepare-worktree: no such directory: $1"
  local src="$FACTORY_MAIN/.entire/settings.local.json" dst
  [ -f "$src" ] || return 0
  dst=$(cd "$1" && pwd -P)
  [ "$dst" = "$(cd "$FACTORY_MAIN" && pwd -P)" ] && return 0
  mkdir -p "$dst/.entire" && cp "$src" "$dst/.entire/settings.local.json"
}

cmd_tripwire() {
  local refs leaked
  refs=$(git -C "$FACTORY_ROOT" ls-remote origin 2>/dev/null) || {
    err "tripwire: could not list origin's refs, so it can't prove no checkpoints leaked. Fix: check the network and gh auth, then re-run"
    return 2
  }
  leaked=$(printf '%s\n' "$refs" | awk '$2 ~ /^refs\/(heads\/|tags\/)?entire\// { print $2 }')
  [ -z "$leaked" ] && return 0
  {
    echo "################################################################"
    echo "ENTIRE TRIPWIRE: session checkpoints are on origin, which is PUBLIC"
    printf '  %s\n' $leaked
    echo "Transcripts (prompts, tool output, home paths) may now be public."
    echo "1. Stop the line:  gh variable set FACTORY_MODE --body stop"
    echo "2. A human deletes the refs on origin:  git push origin --delete <ref> (each ref above)"
    echo "3. Find the machine that pushed them:  scripts/factory/entire.sh preflight  (checkpoint remote missing?)"
    echo "################################################################"
  } >&2
  return 1
}

cmd_pr_links() {
  [ $# = 2 ] || usage_die "usage: entire.sh pr-links <base> <head>"
  need_commit "$1"; need_commit "$2"
  checkpoint_rows "$1..$2" |
    awk -F '\t' '{ printf "- `%s` (%s %s): `entire checkpoint explain %s`\n", $1, $2, $3, $1 }'
}

cmd_attach_review() {
  [ $# = 2 ] || usage_die "usage: entire.sh attach-review <session_id> <head>"
  local id=$1 head=$2
  printf '%s\n' "$id" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9._-]*$' || usage_die "attach-review: bad session id"
  need_commit "$head"
  has_entire || { err "attach-review: entire not installed; review session not recorded"; return 0; }
  # attach rewrites an unpushed commit to add a trailer, which would change the reviewed SHA.
  if [ -z "$(git -C "$FACTORY_ROOT" for-each-ref --contains "$head" --format=x refs/remotes/origin | head -n1)" ]; then
    err "attach-review: $head isn't on origin yet; not attaching (it would rewrite the commit)"
    return 0
  fi
  entire_here session attach "$id" --commit "$head" --review --force --agent claude-code 1>&2 ||
    err "attach-review: entire session attach failed; review session not recorded (the review itself is unaffected)"
  return 0
}

cmd_salvage_note() {
  [ $# = 1 ] || usage_die "usage: entire.sh salvage-note <branch>"
  local b=$1
  printf '%s\n' "$b" | grep -Eq '^[A-Za-z0-9._/-]+$' && git check-ref-format --branch "$b" >/dev/null 2>&1 ||
    usage_die "salvage-note: bad branch name"
  cat <<EOF
**Continue the agent's session** (needs Entire on your machine, see \`docs/entire.md\`):
\`\`\`sh
git fetch origin $b && git switch $b && entire session resume $b
\`\`\`
\`entire session resume\` restores the agent's Claude transcript and prints the \`claude --resume <session-id>\` to run, so you pick up with its full context.
EOF
}

cmd_explain() {
  [ $# = 1 ] || usage_die "usage: entire.sh explain <issue-number>"
  case "$1" in '' | *[!0-9]*) usage_die "explain: issue must be a number" ;; esac
  local n=$1 branch base rows last
  branch=$(git -C "$FACTORY_ROOT" for-each-ref --sort=-committerdate --format='%(refname:short)' \
    "refs/heads/agent/$n-*" "refs/remotes/origin/agent/$n-*" | head -n1)
  [ -n "$branch" ] || die "no branch agent/$n-* here. Fix: git fetch origin, then re-run (merged branches are deleted)"
  base="origin/$FACTORY_BASE"
  git -C "$FACTORY_ROOT" rev-parse -q --verify "$base^{commit}" >/dev/null || base=$FACTORY_BASE
  rows=$(checkpoint_rows "$base..$branch")
  [ -n "$rows" ] || die "$branch has no Entire-Checkpoint trailers (was Entire on for that worker? entire.sh preflight)"
  echo "Issue #$n, branch $branch: $(printf '%s\n' "$rows" | grep -c .) checkpoint(s)"
  printf '%s\n' "$rows" | awk -F '\t' '{ printf "  %s  %s %s\n", $1, $2, $3 }'
  last=$(printf '%s\n' "$rows" | tail -n1 | cut -f1)
  echo
  echo "Last checkpoint, $last:"
  has_entire || die "entire not installed; run: entire checkpoint explain $last"
  entire_here checkpoint explain "$last" --no-pager
}

cmd_tokens() {
  [ $# -le 1 ] || usage_die "usage: entire.sh tokens [<base>..<head>]"
  local range=${1:-HEAD} rows id sha t n=0 missing=0
  git -C "$FACTORY_ROOT" rev-list -n1 "$range" >/dev/null 2>&1 || usage_die "tokens: bad range: $range"
  has_entire || die "entire not installed. Fix: install the version in .entire/version-pin"
  rows=$(checkpoint_rows "$range")
  if [ -z "$rows" ]; then echo "No Entire checkpoints in $range."; return 0; fi
  local ti=0 tr=0 tw=0 to=0 tc=0
  echo "| checkpoint | commit | input | cache read | cache write | output | API calls |"
  echo "|---|---|---:|---:|---:|---:|---:|"
  while IFS="$(printf '\t')" read -r id sha _; do
    n=$((n + 1))
    t=$(entire_here checkpoint tokens "$id" --json 2>/dev/null |
      jq -r '.tokens // empty | [.input, .cache_read, .cache_write, .output, .api_calls] | map(. // 0) | @tsv' 2>/dev/null)
    if [ -z "$t" ]; then
      missing=$((missing + 1))
      echo "| \`$id\` | $sha | – | – | – | – | – |"
      continue
    fi
    set -- $t
    ti=$((ti + $1)) tr=$((tr + $2)) tw=$((tw + $3)) to=$((to + $4)) tc=$((tc + $5))
    echo "| \`$id\` | $sha | $1 | $2 | $3 | $4 | $5 |"
  done <<EOF
$rows
EOF
  echo "| **total** ($n checkpoints) | | $ti | $tr | $tw | $to | $tc |"
  local in_side=$((ti + tr + tw))
  [ "$in_side" -gt 0 ] && echo "Cache reads: $((tr * 100 / in_side))% of input-side tokens."
  [ "$missing" -gt 0 ] && echo "No token data for $missing checkpoint(s) (not fetched locally, or not a Claude session)."
  return 0
}

cmd_enable() {
  if [ -n "$FACTORY_EVENT_START" ]; then
    local start
    start=$(iso_digits "$FACTORY_EVENT_START") || usage_die "FACTORY_EVENT_START must be ISO-8601 UTC like 2026-11-28T14:00:00Z (got: $FACTORY_EVENT_START)"
    [ "$(date -u +%Y%m%d%H%M%S)" -ge "$start" ] ||
      die "refusing before the event start ($FACTORY_EVENT_START): sessions captured before it count against the team's authenticity score. Re-run after the start."
  fi
  command -v gh >/dev/null 2>&1 || die "gh not found. Fix: install the GitHub CLI, then gh auth login"
  command -v jq >/dev/null 2>&1 || die "jq not found. Fix: install jq"
  has_entire || die "entire not found. Fix: install Entire (docs/entire.md → Kickoff), the version in .entire/version-pin if present"
  gh auth status >/dev/null 2>&1 || die "gh is not logged in. Fix: gh auth login"
  local slug sessions why
  why=$(local_identity_problem) && die "$why"
  slug=$(origin_slug) || die "origin is not a GitHub repo URL. Fix: git remote set-url origin https://github.com/<owner>/<repo>.git"
  sessions="$slug-sessions"
  why=$(sessions_repo_problem "$sessions") && die "$why"

  cd "$FACTORY_ROOT" || exit 2
  entire_enable 1>&2 || die "entire enable failed (output above)"
  entire configure --local --checkpoint-remote "github:$sessions" </dev/null 1>&2 ||
    die "entire configure --local --checkpoint-remote failed (output above)"

  jq_edit .entire/settings.json --arg repo "$sessions" '. * {
      enabled: true,
      strategy: "manual-commit",
      checkpoints: {primary: {type: "git-refs"}},
      strategy_options: {push_sessions: true, checkpoint_remote: {provider: "github", repo: $repo}},
      commit_linking: "always",
      telemetry: false,
      sign_checkpoint_commits: false,
      redaction: {drop_images: true, pii: {enabled: true}}
    }' || die "could not update .entire/settings.json"
  local_identity_redactions
  git config gc.auto 0

  if ! entire graph setup --repo . </dev/null 1>&2; then
    err "warning: entire graph isn't available, so agents get no code graph. Fix: entire plugin install graph, then re-run"
  fi
  local ver
  ver=$(entire_version)
  [ -f .entire/version-pin ] || [ -z "$ver" ] || printf '%s\n' "$ver" >.entire/version-pin
  git check-ignore -q .entire/settings.local.json ||
    err "warning: .entire/settings.local.json is not gitignored. Fix: add it to .entire/.gitignore before committing"
  git check-ignore -q .claude/settings.local.json || { printf '/.claude/settings.local.json\n' >>.gitignore; }

  local f changed=""
  for f in .entire/settings.json .entire/.gitignore .entire/version-pin .entire/agent-guide.md .claude/settings.json .gitignore AGENTS.md CLAUDE.md; do
    [ -e "$f" ] && [ -n "$(git status --porcelain -- "$f")" ] && changed="$changed $f"
  done
  echo "Entire is on for $slug: checkpoints go to $sessions (private), git-refs backend, version ${ver:-unknown}."
  if [ -n "$changed" ]; then
    echo "Commit these (once, from this machine):"
    echo "  git add$changed && git commit -m \"chore: enable Entire session capture\""
  else
    echo "Nothing to commit; this machine is set up."
  fi
  echo "Every teammate: install entire $(cat .entire/version-pin 2>/dev/null || echo "$ver") and run scripts/factory/entire.sh enable once."
}

# This machine's home, username and hostname as custom redactions (they become REDACTED in text fields).
# Per-machine file only: they identify the machine, so they are never committed. Path-valued fields
# (cwd, file_path, ...) bypass Entire's redaction, so this is defence in depth, not a guarantee.
local_identity_redactions() {
  local f=.entire/settings.local.json
  [ -f "$f" ] || echo '{}' >"$f"
  jq_edit "$f" --arg home "${HOME:-}" --arg homes "$HOME_PATH_RE" --arg u "$LOCAL_USER" --arg h "${LOCAL_HOST%%.*}" '
      def re: gsub("(?<c>[\\\\.+*?()|\\[\\]{}^$])"; "\\\(.c)");
      def word($s): if ($s | test("^[A-Za-z0-9._-]{3,}$")) then "\\b" + ($s | re) + "\\b" else null end;
      .redaction.custom_redactions += ({home_paths: $homes}
        + (if ($home | length) > 1 then {local_home: ($home | re)} else {} end)
        + (if word($u) then {local_user: word($u)} else {} end)
        + (if word($h) then {local_host: word($h)} else {} end))' ||
    err "warning: could not add this machine's redactions to $f"
}

cmd_preflight() {
  if [ "$FACTORY_ENTIRE" = 0 ]; then echo "entire: off (FACTORY_ENTIRE=0)"; return 0; fi
  if ! has_entire; then
    [ "$FACTORY_ENTIRE" = 1 ] && die "FACTORY_ENTIRE=1 but entire is not installed. Fix: install the version in .entire/version-pin (docs/entire.md), or set FACTORY_ENTIRE=auto in factory.local"
    err "warning: entire not installed; this machine's agent sessions won't be captured (docs/entire.md)"
    return 0
  fi
  if [ ! -f "$FACTORY_ROOT/.entire/settings.json" ]; then
    [ "$FACTORY_ENTIRE" = 1 ] && die "FACTORY_ENTIRE=1 but this repo isn't enabled. Fix: scripts/factory/entire.sh enable"
    err "warning: entire installed but this repo isn't enabled yet. Fix: scripts/factory/entire.sh enable (at the event start)"
    return 0
  fi
  local problems=0 ver pin slug sessions why line
  problem() { err "$1"; problems=$((problems + 1)); }
  ver=$(entire_version)
  if [ -f "$FACTORY_ROOT/.entire/version-pin" ]; then
    pin=$(tr -d ' \tv\r\n' <"$FACTORY_ROOT/.entire/version-pin")
    [ "${ver#v}" = "$pin" ] || problem "entire is ${ver:-unknown} but the team pinned $pin. Fix: install entire $pin (older CLIs reject newer settings and capture nothing)"
  fi
  while IFS= read -r line; do [ -n "$line" ] && problem "$line"; done <<EOF
$(repo_problems)
EOF
  why=$(local_identity_problem) && problem "$why"
  [ "$(cmd_claude_hooks 2>/dev/null | jq '.hooks | length' 2>/dev/null)" -gt 0 ] 2>/dev/null ||
    problem ".claude/settings.json has no Entire hooks. Fix: scripts/factory/entire.sh enable, then commit .claude/settings.json"
  if slug=$(origin_slug); then
    sessions="$slug-sessions"
    if ! command -v gh >/dev/null 2>&1; then
      problem "gh not found, so the sessions repo's owner and visibility can't be checked. Fix: install gh, gh auth login"
    elif why=$(sessions_repo_problem "$sessions"); then
      problem "$why"
    fi
    # Git for Windows' grep aborts on `grep -iF` over this output, so match in bash instead.
    case "$(lower "$(entire_here status 2>&1)")" in
      *"$(lower "$sessions")"*) ;;
      *) problem "entire status doesn't name $sessions as the checkpoint destination. Fix: scripts/factory/entire.sh enable, then entire status" ;;
    esac
  fi
  [ "$(git -C "$FACTORY_ROOT" config --get gc.auto)" = 0 ] || problem "gc.auto isn't 0 (auto-gc corrupts Entire's worktree index). Fix: git config gc.auto 0"
  [ "$problems" = 0 ] || return 1
  echo "entire: ok (${ver:-unknown}, checkpoints → $sessions)"
}

# Run "$@" with a wall-clock limit; returns the command's status, or 124 on timeout.
run_with_timeout() {
  local secs=$1 pid watcher rc
  shift
  "$@" &
  pid=$!
  (
    trap 'kill "$s" 2>/dev/null; exit 0' TERM
    sleep "$secs" & s=$!
    wait "$s"
    kill -TERM "$pid" 2>/dev/null
  ) &
  watcher=$!
  wait "$pid"
  rc=$?
  kill -TERM "$watcher" 2>/dev/null
  wait "$watcher" 2>/dev/null
  return $rc
}

cmd_selftest() {
  local t tmp rc
  for t in git jq claude entire; do command -v "$t" >/dev/null 2>&1 || { echo "selftest FAIL: $t not on PATH"; return 1; }; done
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/entire-selftest.XXXXXX") || { echo "selftest FAIL: mktemp"; return 1; }
  tmp=$(cd "$tmp" && pwd -P)
  # shellcheck disable=SC2064 # expand $tmp now: the trap must delete this run's directory
  trap "rm -rf '$tmp'; exit 130" INT TERM
  (selftest_in "$tmp")
  rc=$?
  rm -rf "$tmp"
  trap - INT TERM
  return $rc
}

# selftest_in <tmp>: the selftest proper, in a subshell so fail() only ends it and the caller cleans up.
selftest_in() {
  local tmp=$1 repo="$1/repo" hooks settings id out reason
  fail() { printf 'selftest FAIL: %s\n' "$*"; exit 1; }
  mkdir -p "$repo" && cd "$repo" || fail "can't create the temp repo"
  git init -q && git symbolic-ref HEAD refs/heads/main
  git config user.name "factory selftest" && git config user.email "selftest@example.invalid" && git config commit.gpgsign false
  echo "# selftest" >README.md && git add README.md && git commit -q -m "chore: init" || fail "initial commit failed"

  entire_enable >"$tmp/enable.log" 2>&1 || fail "entire enable failed: $(tail -n 3 "$tmp/enable.log")"
  hooks=$(FACTORY_ROOT=$repo cmd_claude_hooks) || fail "couldn't read Entire's hooks from .claude/settings.json"
  [ "$(printf '%s' "$hooks" | jq '.hooks | length')" -gt 0 ] || fail "entire enable wrote no Claude hooks to .claude/settings.json"

  # The per-call settings file, built the way the runner does: Entire's hooks + a minimal allowlist.
  settings="$tmp/settings.json"
  printf '%s' "$hooks" | jq '{permissions: {allow: ["Read", "Write", "Edit", "Bash(git add *)", "Bash(git commit *)", "Bash(git status *)"]}} + .' >"$settings"

  # Spell out the commands: haiku sometimes chains `cd <repo> && git add … && git commit …`, which the
  # allowlist's `Bash(git add *)` / `Bash(git commit *)` prefixes reject, so it "finished without committing" (#80).
  run_with_timeout "$FACTORY_ENTIRE_SELFTEST_SECONDS" claude -p "You are already in the right git repository. Use the Write tool to create hello.txt containing hi. Then make two separate Bash tool calls with exactly these commands: first \`git add hello.txt\`, then \`git commit -m test\`. Do not cd, do not chain commands with && or ;, and run nothing else." \
    --model haiku --max-turns 6 --setting-sources "" --settings "$settings" \
    --permission-mode dontAsk --output-format json --strict-mcp-config </dev/null >"$tmp/claude.json" 2>"$tmp/claude.err"
  out=$?
  if [ "$(git log -1 --format=%s)" != test ]; then
    reason=$(jq -r 'if .is_error then "claude error: \(.result // "unknown")" else "claude finished (\(.subtype // "ok")) without committing" end' "$tmp/claude.json" 2>/dev/null | head -c 300)
    [ "$out" = 124 ] && reason="claude timed out after ${FACTORY_ENTIRE_SELFTEST_SECONDS}s"
    fail "no 'test' commit. ${reason:-claude exited $out: $(head -c 300 "$tmp/claude.err")}"
  fi
  id=$(git log -1 --format='%(trailers:key=Entire-Checkpoint,valueonly)' | head -n1 | tr -d ' ')
  [ -n "$id" ] || fail "the commit has no Entire-Checkpoint trailer, so Entire's hooks didn't capture the session under --setting-sources \"\""
  entire checkpoint list --json </dev/null 2>/dev/null | grep -qF "$id" ||
    entire checkpoint list --no-pager </dev/null 2>/dev/null | grep -qF "$id" ||
    fail "commit has trailer $id but entire checkpoint list doesn't show it"
  echo "selftest PASS: claude -p with --setting-sources \"\" committed $(git log -1 --format=%h) with Entire-Checkpoint $id, listed by entire checkpoint list"
}

cmd_dispatch() {
  has_entire || die "entire not installed"
  cd "$FACTORY_ROOT" && exec entire dispatch --local "$@"
}

# Dry run of the sponsor's judge on this clone. Spends tokens (it runs a claude-code agent).
cmd_judge() {
  has_entire || die "entire not installed"
  [ -n "$FACTORY_EVENT_START" ] || die "set FACTORY_EVENT_START (ISO-8601 UTC) so the judge scores authenticity against the real start"
  entire judge version </dev/null >/dev/null 2>&1 ||
    die "entire judge isn't installed. Fix: go install github.com/entireio/entire-judge/cmd/entire-judge@latest && entire plugin install \"\$(go env GOPATH)/bin/entire-judge\" --force (needs entire-brain)"
  err "note: \`entire judge add <url>\` fetches only refs/heads/entire/* (the branch backend), so on our git-refs checkpoints it finds nothing."
  err "      This runs \`entire judge run\` in this clone, which has the refs. Confirm with the Entire sponsor how sessions are judged;"
  err "      if they need the branch format, publish a copy to the private sessions repo only, never origin."
  cd "$FACTORY_ROOT" && exec entire judge run . --agent claude-code --started-at "$FACTORY_EVENT_START" --plain "$@"
}

# Human-only, opt-in: sign in to entire.com and mirror origin there so Trails can review branches.
cmd_trails_setup() {
  has_entire || die "entire not installed"
  local slug ans
  slug=$(origin_slug) || die "origin is not a GitHub repo URL"
  cat >&2 <<EOF
trails-setup sends data to entire.com, a third party:
  1. entire login: signs you in with your GitHub account.
  2. entire repo mirror add: entire.com mirrors $slug (origin: public code, no session transcripts).
     Needs the Entire GitHub App installed on the repo.
Trails you create afterwards (entire trail create) publish that branch, its diff and its review on entire.com.
Trails are advisory: they never gate a merge, and the runner never calls this.
EOF
  printf 'Continue? [y/N] ' >&2
  read -r ans || ans=""
  case "$ans" in y | Y | yes | YES) ;; *) err "nothing sent"; return 1 ;; esac
  cd "$FACTORY_ROOT" || exit 2
  entire login 1>&2 || die "entire login failed (try: entire login --device)"
  entire repo mirror add 1>&2 || die "entire repo mirror add failed (is the Entire GitHub App installed on $slug?)"
  echo "Mirrored $slug on entire.com. Create a trail for a branch: entire trail create --title \"<title>\""
}

cmd_env() { printf '%s\n' $ENTIRE_ENV; }

SUBCOMMANDS="available graph-available env enable preflight claude-hooks allow-rules prepare-worktree tripwire pr-links attach-review salvage-note explain tokens selftest dispatch judge trails-setup"

main() {
  [ $# -ge 1 ] || usage_die "usage: entire.sh <$(echo "$SUBCOMMANDS" | tr ' ' '|')> [args]"
  local sub=$1
  shift
  case " $SUBCOMMANDS " in *" $sub "*) ;; *) usage_die "unknown subcommand '$sub'. One of: $SUBCOMMANDS" ;; esac
  local fn="cmd_$(printf '%s' "$sub" | tr - _)"
  case "$sub" in
    # Machine output for the runner's hot path (fixed text or committed JSON), and terminal handoffs.
    available | graph-available | env | claude-hooks | allow-rules | dispatch | judge) "$fn" "$@" ;;
    *) set -o pipefail; "$fn" "$@" | redact ;;
  esac
}

main "$@"
