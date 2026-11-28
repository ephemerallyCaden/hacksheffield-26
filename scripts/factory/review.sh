#!/bin/bash
# One review round with a fresh, read-only reviewer on the current branch / PR (docs/factory.md → Review findings).
#   review.sh [--pr N] [--round R] [--range A..B] [--json] [--issue N]
# Default: the PR for the current branch; round = 1 + its factory:review markers; range = the whole PR for round 1,
# else <last reviewed head>..HEAD. Posts the marker comment + ledger entry, prints a findings table (raw JSON with --json).
# With --range and no --pr: reviews locally, prints only, posts nothing. run.sh uses the same code (factory_review_round).
# Exit: 0 clean · 1 findings (action_required or contested) · 3 incomplete (never clean) · 2 usage · 5 Claude login · 6 usage limit
set -o pipefail
. "$(dirname "$0")/config.sh" || exit 2
. "$(dirname "$0")/lib.sh" || exit 2
usage() { sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }
PR="" RANGE="" ISSUE="" ROUND="" JSON=0
while [ $# -gt 0 ]; do
  case $1 in
    --pr) PR=${2:-}; shift ;;
    --range) RANGE=${2:-}; shift ;;
    --issue) ISSUE=${2:-}; shift ;;
    --round) ROUND=${2:-}; shift ;;
    --json) JSON=1 ;;
    -h | --help) usage ;;
    *) echo "review.sh: unknown argument: $1" >&2; usage ;;
  esac
  shift
done
trap 'rm -rf "$FACTORY_TMP"' EXIT
trap 'factory_kill_child; exit 130' INT
trap 'factory_kill_child; exit 143' TERM
FACTORY_WT=$FACTORY_ROOT
FACTORY_BRANCH=$(git rev-parse --abbrev-ref HEAD)
factory_identity
[ -n "$PR" ] || [ -n "$RANGE" ] || PR=$(gh pr view --json number,headRefOid,baseRefName 2>/dev/null | jq -r '.number // empty')
REPORT="$FACTORY_TMP/report.md" PRIOR="$FACTORY_TMP/prior.json"
echo '[]' >"$PRIOR"; : >"$REPORT"
if [ -n "$PR" ]; then
  pj=$(gh pr view "$PR" --json number,body,headRefName 2>/dev/null) || { echo "review.sh: can't read PR #$PR" >&2; exit 2; }
  printf '%s' "$pj" | jq -r '.body // ""' >"$REPORT"
  [ -n "$ISSUE" ] || ISSUE=$(printf '%s' "$pj" | jq -r '(.body // "" | capture("(?i)(closes|fixes|resolves) #(?<n>[0-9]+)").n) // empty')
  comments=$(factory_api_list "issues/$PR/comments") || comments='[]'
  printf '%s' "$comments" | jq '[.[].body | select(startswith("<!-- factory:review ") and contains("status=complete"))
      | capture("round=(?<r>[0-9]+) head=(?<h>[0-9a-f]+)") + {json: (capture("```json\n(?<j>[^\n]*)\n```").j // "{}" | fromjson)}] as $rev
    | [.[].body | select(startswith("<!-- factory:dispositions ")) | {r: capture("round=(?<r>[0-9]+)").r, d: (capture("```json\n(?<j>[^\n]*)\n```").j // "[]" | fromjson)}] as $dis
    | [$rev[] | . as $v | {round: ($v.r | tonumber), head: $v.h, findings: ($v.json.findings // []), contested: ($v.json.contested // []),
        dispositions: ([$dis[] | select(.r == $v.r) | .d[]])}]' >"$PRIOR" 2>/dev/null || echo '[]' >"$PRIOR"
  [ -n "$ROUND" ] || ROUND=$(( $(printf '%s' "$comments" | jq '[.[] | select(.body | startswith("<!-- factory:review "))] | length') + 1 ))
  [ -n "$RANGE" ] || { last=$(jq -r 'max_by(.round) | .head // empty' "$PRIOR"); [ -n "$last" ] && RANGE="$last..$(git rev-parse HEAD)"; }
fi
[ -n "$ISSUE" ] || ISSUE=$(echo "$FACTORY_BRANCH" | sed -n 's#^[a-z]*/\([0-9][0-9]*\)-.*#\1#p')
[ -n "$ISSUE" ] || { echo "review.sh: can't tell which issue this is; pass --issue N" >&2; exit 2; }
: "${ROUND:=1}"
[ -n "$RANGE" ] || RANGE="$(git merge-base "origin/$FACTORY_BASE" HEAD)..$(git rev-parse HEAD)"
FACTORY_ISSUE=$ISSUE FACTORY_PR=$PR
FACTORY_TESTS_SHA=$(factory_tests_commits . "$(git merge-base "origin/$FACTORY_BASE" HEAD 2>/dev/null || echo "${RANGE%%..*}")..HEAD" "$ISSUE" | tail -n 1)
export FACTORY_ISSUE
OUT="$FACTORY_STATE/calls/issue-$ISSUE/review-r$ROUND-manual.json"
mkdir -p "$(dirname "$OUT")"
factory_review_round "$ROUND" "$RANGE" "$PRIOR" "$REPORT" "$OUT"; rc=$?
case $rc in
  0 | 1) [ "$JSON" = 1 ] && { jq . "$OUT"; exit $rc; }
    jq -r '"round \(.head[0:12]): " + ([.findings[]? | "\n- \(.id) \(.severity) \(.file):\(.line) \(.claim)"] | join("")) + (if (.contested // [] | length) > 0 then "\ncontested: " + ([.contested[].id] | join(", ")) else "" end)' "$OUT"
    [ $rc = 0 ] && echo "REVIEW CLEAN round $ROUND" || echo "REVIEW FINDINGS round $ROUND" ;;
  3) echo "REVIEW INCOMPLETE round $ROUND (not clean; run it once more)" ;;
  5) echo "REVIEW FAILED: Claude login (run claude and log in)" ;;
  6) echo "REVIEW FAILED: usage limit persists" ;;
esac
exit $rc
