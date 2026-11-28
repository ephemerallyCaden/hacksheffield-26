# shellcheck shell=bash
# Helpers for gate.test.sh and guard.test.sh. Source it; don't execute it. Bash 3.2 compatible.

TESTS_RUN=0
TESTS_FAILED=0
TESTS_FAILED_CHECKS=0
_T_CURRENT=
_T_FAILS_BEFORE=0

t_begin() { _T_CURRENT=$1; TESTS_RUN=$((TESTS_RUN + 1)); _T_FAILS_BEFORE=$TESTS_FAILED_CHECKS; }

# t_fail <message>: record a failed check in the current test.
t_fail() {
  TESTS_FAILED_CHECKS=$((TESTS_FAILED_CHECKS + 1))
  printf 'FAIL %s: %s\n' "$_T_CURRENT" "$1"
}

# t_end: print ok/not ok for the current test.
t_end() {
  if [ "$TESTS_FAILED_CHECKS" -eq "$_T_FAILS_BEFORE" ]; then
    printf 'ok   %s\n' "$_T_CURRENT"
  else
    TESTS_FAILED=$((TESTS_FAILED + 1))
    printf 'not ok %s\n' "$_T_CURRENT"
  fi
}

assert_eq() {  # assert_eq <expected> <actual> <what>
  [ "$1" = "$2" ] || t_fail "$3: expected [$1], got [$2]"
}

assert_contains() {  # assert_contains <haystack> <needle> <what>
  case "$1" in *"$2"*) ;; *) t_fail "$3: missing [$2] in output:
$1" ;; esac
}

assert_not_contains() {  # assert_not_contains <haystack> <needle> <what>
  case "$1" in *"$2"*) t_fail "$3: unexpected [$2] in output:
$1" ;; *) ;; esac
}

# t_summary <suite>: print the summary line and exit non-zero if anything failed.
t_summary() {
  printf '%s: %d tests, %d failed\n' "$1" "$TESTS_RUN" "$TESTS_FAILED"
  [ "$TESTS_FAILED" -eq 0 ]
}

# Remove every FACTORY_* variable from the environment so the developer's shell can't leak in.
t_clean_env() {
  local v
  for v in $(env | sed -n 's/^\(FACTORY_[A-Za-z0-9_]*\)=.*/\1/p'); do unset "$v"; done
  unset GITHUB_HEAD_REF GITHUB_ACTIONS CI
  export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
  export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
}
