#!/bin/bash
# Un-claim an issue by hand: release.sh N → removes in-progress / in-review, adds ready, unassigns you, posts a release comment.
# Exit: 0 released · 1 gh failed · 2 usage
set -o pipefail
. "$(dirname "$0")/config.sh" || exit 2
. "$(dirname "$0")/lib.sh" || exit 2
trap 'rm -rf "$FACTORY_TMP"' EXIT
N=${1:-}
[ -n "$N" ] && [ "$N" -eq "$N" ] 2>/dev/null || { echo "usage: release.sh N" >&2; exit 2; }
factory_identity
factory_issue_json "$N" >/dev/null || { echo "release.sh: can't read issue #$N" >&2; exit 1; }
factory_comment issue "$N" "<!-- factory:release worker=human:$FACTORY_ME -->
Released by hand by \`$FACTORY_ME\` (\`scripts/factory/release.sh\`). Any partial work stays on its \`agent/$N-…\` branch." || exit 1
gh issue edit "$N" --remove-label in-progress --remove-label in-review --add-label ready --remove-assignee @me >/dev/null || exit 1
echo "released #$N (now ready)"
