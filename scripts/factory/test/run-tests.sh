#!/bin/bash
# Runs the factory's own test suite: `bash -n` on every factory script under /bin/bash (3.2 on macOS),
# then every scripts/factory/test/*.test.sh. Usage: run-tests.sh [file-pattern]  (T_ONLY=regex filters tests)
cd "$(dirname "$0")" || exit 2
BASH_BIN=${T_BASH:-/bin/bash}
files=0 failed=0 syntax=0
for s in ../*.sh ../agent-settings.json ./*.sh ./fakes/*; do
  case $s in *.json) jq -e . "$s" >/dev/null || { echo "invalid JSON: $s"; syntax=$((syntax + 1)); }; continue ;; esac
  "$BASH_BIN" -n "$s" || { echo "syntax error: $s"; syntax=$((syntax + 1)); }
done
for t in ./*.test.sh; do
  [ -n "${1:-}" ] && case $t in *"$1"*) ;; *) continue ;; esac
  files=$((files + 1))
  T_BASH=$BASH_BIN "$BASH_BIN" "$t" || failed=$((failed + 1))
done
echo "FACTORY TESTS $([ $((failed + syntax)) = 0 ] && echo PASS || echo FAIL): $files files, $failed failed, $syntax syntax errors ($("$BASH_BIN" -c 'echo $BASH_VERSION'))"
[ $((failed + syntax)) = 0 ]
