#!/bin/bash
# The factory board: ready / in-progress (worker, age) / in-review (PR, round) / needs-human (reason) / merged today,
# plus FACTORY_MODE, base CI, demo-broken, reverts and needs-human rate, and this machine's agent cost.
set -o pipefail
. "$(dirname "$0")/config.sh" || exit 2
. "$(dirname "$0")/lib.sh" || exit 2
trap 'rm -rf "$FACTORY_TMP"' EXIT
gh auth status >/dev/null 2>&1 || { echo "status.sh: gh auth status failed; run 'gh auth login'" >&2; exit 5; }
today=$(date -u +%Y-%m-%d)
factory_line_state
echo "FACTORY_MODE: $(factory_mode)   base CI ($FACTORY_BASE): $FACTORY_CI${FACTORY_DEMO_BROKEN:+   demo-broken: $FACTORY_DEMO_BROKEN}"
[ "$FACTORY_LINE_STOPPED" = 1 ] && echo "STOP THE LINE: $FACTORY_LINE_REASON (only P0 is worked)"
issues=$(gh issue list --state open --limit 300 --json number,title,labels,assignees,createdAt 2>/dev/null) || issues='[]'
prs=$(gh pr list --state open --limit 200 --json number,title,headRefName,body 2>/dev/null) || prs='[]'
with() { printf '%s' "$issues" | jq -c --arg l "$1" '[.[] | select([.labels[].name] | index($l))] | sort_by(.number)[]'; }
section() { echo; echo "$1 ($(printf '%s' "$issues" | jq --arg l "$2" '[.[] | select([.labels[].name] | index($l))] | length'))"; }

section READY ready
printf '%s' "$issues" | jq -r '[.[] | select([.labels[].name] as $l | ($l | index("ready")) and ([$l[] | select(IN("in-progress", "in-review", "needs-human"))] | length == 0))]
  | sort_by(.number)[] | "  #\(.number) " + ([.labels[].name | select(test("^P[0-2]$"))] | if length > 0 then "[\(.[0])] " else "" end) + .title'

section "IN PROGRESS" in-progress
with in-progress | while IFS= read -r j; do
  n=$(printf '%s' "$j" | jq -r .number)
  factory_api_list "issues/$n/comments" | jq -r --arg t "$(printf '%s' "$j" | jq -r .title)" --argjson n "$n" '
    [.[] | select(.body | startswith("<!-- factory:claim worker="))] | last
    | if . == null then "  #\($n) \($t) — (no claim comment: a human?)"
      else ((now - (.created_at | fromdateiso8601)) / 60 | floor) as $m
        | "  #\($n) \($t) — \(.body | capture("worker=(?<w>[^ ]+)").w), " + (if $m >= 60 then "\($m / 60 | floor)h\($m % 60)m" else "\($m)m" end) end'
done

section "IN REVIEW" in-review
with in-review | while IFS= read -r j; do
  n=$(printf '%s' "$j" | jq -r .number); t=$(printf '%s' "$j" | jq -r .title)
  pr=$(printf '%s' "$prs" | jq -r --arg n "$n" 'map(select((.headRefName | startswith("agent/\($n)-")) or ((.body // "") | test("(?i)closes #\($n)([^0-9]|$)")))) | first | .number // empty')
  if [ -z "$pr" ]; then echo "  #$n $t — (no open PR)"; continue; fi
  round=$(factory_api_list "issues/$pr/comments" | jq -r '[.[].body | select(startswith("<!-- factory:review ")) | capture("round=(?<r>[0-9]+)").r | tonumber] | max // 0')
  echo "  #$n $t — PR #$pr, round $round"
done

section "NEEDS HUMAN" needs-human
with needs-human | while IFS= read -r j; do
  n=$(printf '%s' "$j" | jq -r .number); t=$(printf '%s' "$j" | jq -r .title)
  why=$(factory_api_list "issues/$n/comments" | jq -r '[.[].body | select(startswith("<!-- factory:needs-human"))] | last // ""
    | split("\n") | map(select(startswith("**Needs a human:** "))) | first // "(no factory comment)" | sub("^\\*\\*Needs a human:\\*\\* "; "")')
  echo "  #$n $t — $why"
done

merged=$(gh pr list --state merged --search "merged:>=$today" --limit 100 --json number,title,mergedAt 2>/dev/null | jq -c --arg d "$today" '[.[] | select((.mergedAt // "") >= $d)]') || merged='[]'
echo; echo "MERGED TODAY ($(printf '%s' "$merged" | jq length))"
printf '%s' "$merged" | jq -r 'sort_by(.mergedAt)[] | "  PR #\(.number) \(.title)"'
echo
git fetch -q origin "$FACTORY_BASE" 2>/dev/null
echo "Reverts on $FACTORY_BASE today: $(git log "origin/$FACTORY_BASE" --since=midnight --grep '^Revert' --format=%H 2>/dev/null | grep -c .)"
awk -F'\t' '$3 == "claimed" { c++; at[$2] = $1 } $3 == "needs-human" { h++ } $3 == "merged" && ($2 in at) { d[++n] = ($1 - at[$2]) / 60 }
  END { printf "Needs-human rate: %d/%d claimed%s (this machine)\n", h, c, (c > 0 ? sprintf(" (%d%%)", 100 * h / c) : "")
        for (i = 1; i <= n; i++) for (j = i + 1; j <= n; j++) if (d[j] < d[i]) { x = d[i]; d[i] = d[j]; d[j] = x }
        if (n) printf "Median claim → merge: %d min (%d merged)\n", (n % 2 ? d[(n + 1) / 2] : (d[n / 2] + d[n / 2 + 1]) / 2), n; else print "Median claim → merge: -" }' "$FACTORY_STATE/outcomes.tsv" 2>/dev/null || echo "Needs-human rate: 0/0 claimed"
midnight=$(perl -MPOSIX -e 'my @t = localtime; print mktime(0, 0, 0, @t[3, 4, 5])')
awk -F'\t' -v m="$midnight" '{ s += $5; if ($1 >= m) d += $5 } END { printf "Cost (this machine): $%.2f total, $%.2f today\n", s, d }' "$FACTORY_STATE/costs.tsv" 2>/dev/null || echo 'Cost (this machine): $0.00'
