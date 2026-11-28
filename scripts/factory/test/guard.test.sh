#!/usr/bin/env bash
# Tests for .claude/hooks/guard.sh (PreToolUse hook for Bash in interactive sessions).
# Standalone: `bash scripts/factory/test/guard.test.sh`; exits non-zero on failure.
set -u

HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/lib-gate.sh"
GUARD="$HERE/../../../.claude/hooks/guard.sh"
SH=${GATE_TEST_BASH:-/bin/bash}

t_clean_env
TMP=$(mktemp -d "${TMPDIR:-/tmp}/guard-test.XXXXXX")
trap 'rm -rf "$TMP"' EXIT

# A project dir whose factory.config sets a custom base and test command.
PROJ="$TMP/proj"
mkdir -p "$PROJ" && git -C "$PROJ" init -q -b feature/x
cat >"$PROJ/factory.config" <<'EOF'
FACTORY_BASE=trunk
FACTORY_TEST_CMD='make check-all'
EOF
export CLAUDE_PROJECT_DIR="$PROJ"

# hook <command>: run the guard on a Bash tool call; sets OUT and RC.
hook() {
  local input
  input=$(jq -n --arg c "$1" --arg d "$PROJ" \
    '{session_id:"s", hook_event_name:"PreToolUse", tool_name:"Bash", cwd:$d, tool_input:{command:$c, description:"x"}}')
  OUT=$(cd "${HOOK_DIR:-$PROJ}" && printf '%s' "$input" | CLAUDE_PROJECT_DIR=${HOOK_DIR:-$PROJ} "$SH" "$GUARD" 2>&1)
  RC=$?
}

decision() { printf '%s' "$OUT" | jq -r '.hookSpecificOutput.permissionDecision // "none"' 2>/dev/null || echo invalid-json; }

expect_deny() {   # expect_deny <command> <reason substring>
  hook "$1"
  [ "$RC" -eq 0 ] || t_fail "[$1] exit $RC"
  if [ "$(decision)" != deny ]; then t_fail "[$1] should be denied, got: ${OUT:-<no output>}"; return; fi
  assert_eq PreToolUse "$(printf '%s' "$OUT" | jq -r .hookSpecificOutput.hookEventName)" "[$1] hookEventName"
  assert_contains "$(printf '%s' "$OUT" | jq -r .hookSpecificOutput.permissionDecisionReason)" "$2" "[$1] reason"
}

expect_allow() {   # expect_allow <command>: no decision, so the normal permission rules apply
  hook "$1"
  [ "$RC" -eq 0 ] || t_fail "[$1] exit $RC"
  [ -z "$OUT" ] || t_fail "[$1] should pass through silently, got: $OUT"
}

TESTS_MSG="scripts/factory/gate.sh"

t_begin "reading .env files is denied, whatever the verb"
for c in "cat .env" "cat ./.env.local" "less .env.production" "head -n 3 .env" "tail .env" "grep KEY .env" \
  "source .env" ". ./.env" "cp .env /tmp/x" "sed -n p .env" "awk 1 .env" "xxd .env" "base64 .env" \
  "cat config/.env" 'cat "$PWD/.env"' "cat '.env.local'" "echo \$(<.env)" "cat .env*" "docker run --env-file=.env img" \
  "node -e 1 && cat .env.development | head" "bash -c 'cat .env'"; do
  expect_deny "$c" ".env"
done
t_end

t_begin ".env.example and look-alikes are allowed"
for c in "cat .env.example" "cp .env.example /tmp/x" "git add .env.example" "echo process.env.API_KEY" \
  "grep -r import.meta.env src" "cat config.env.ts" "ls -la" "cat .envrc.md" "echo environment"; do
  expect_allow "$c"
done
t_end

t_begin "git add -A / --all / . is denied; explicit paths are fine"
for c in "git add -A" "git add --all" "git add ." "git add -Av" "git add ./" "git add :/" "git -C sub add ." \
  "cd src && git add ."; do
  expect_deny "$c" "explicit paths"
done
for c in "git add src/app.ts tests/app.test.ts" "git add -p src/app.ts" "git status" "git add .github/workflows/ci.yml"; do
  expect_allow "$c"
done
t_end

t_begin "force pushes and pushes to main or the configured base are denied"
for c in "git push --force" "git push -f origin agent/3-x" "git push --force-with-lease" "git push origin +agent/3-x" \
  "git push -uf origin x" "git push origin main" "git push origin HEAD:main" "git push origin trunk" \
  "git push origin feature:refs/heads/main" "git push --all" "git push origin :main"; do
  expect_deny "$c" "push"
done
for c in "git push -u origin HEAD" "git push origin human/3-thing" "git push" "git pull --rebase" "git log origin/main"; do
  expect_allow "$c"
done
t_end

t_begin "git push with no refspec while on the base branch is denied"
git -C "$PROJ" symbolic-ref HEAD refs/heads/trunk
expect_deny "git push" "push"
git -C "$PROJ" symbolic-ref HEAD refs/heads/feature/x
t_end

t_begin "skipping hooks is denied"
expect_deny "git commit --no-verify -m wip" "hooks"
expect_deny "git commit -n -m wip" "hooks"
expect_allow 'git commit -m "-n is a flag we document"'
expect_allow "git commit -m 'feat(#3): add the thing'"
t_end

t_begin "direct test-runner invocations are denied with a pointer to the gate"
for c in "npm test" "npm t" "npm run test" "npm run test:unit -- --watch" "pnpm test" "pnpm run test:e2e" "yarn test" \
  "yarn run test" "bun test" "npx vitest" "npx vitest run src/a.test.ts" "npx jest" "npx playwright test" \
  "vitest run" "jest --watch" "./node_modules/.bin/vitest" "pytest" "pytest -q tests/test_api.py" \
  "python -m pytest" "python3 -m pytest -x" ".venv/bin/pytest" "uv run pytest" "go test ./..." "cargo test" \
  "CI=1 npm test" "cd web && npm test" "npm run build && npm test" "make check-all" "bash -c 'npm test'" \
  "timeout 60 npx vitest"; do
  expect_deny "$c" "$TESTS_MSG"
done
t_end

t_begin "the gate, builds, lint and installs are allowed"
for c in "scripts/factory/gate.sh" "scripts/factory/gate.sh --issue 3" "./scripts/factory/gate.sh --issue 3 --no-red" \
  "bash scripts/factory/gate.sh --issue 3" "npm run build" "npm run lint" "npm run typecheck" "npx tsc --noEmit" \
  "npm install zod" "npm ci" "pnpm install" "pip install -r requirements.txt" "python manage.py migrate" \
  "go build ./..." "cargo build" "grep -rn 'describe(' src" "cat src/app.test.ts" "git log --oneline -5" \
  "npm run latest-check" "make build"; do
  expect_allow "$c"
done
t_end

t_begin "in a worktree, factory.local comes from the main checkout (as in config.sh)"
git -C "$PROJ" commit -q --allow-empty -m init
git -C "$PROJ" worktree add -q -b feature/wt "$TMP/wt"
cp "$PROJ/factory.config" "$TMP/wt/"
echo "FACTORY_TEST_CMD='make local-suite'" >"$PROJ/factory.local"
HOOK_DIR="$TMP/wt" expect_deny "make local-suite" "$TESTS_MSG"
HOOK_DIR="$TMP/wt" expect_allow "make check-all"
rm "$PROJ/factory.local"
t_end

# file_hook <tool> <path>: run the guard on a file tool call; sets OUT and RC.
file_hook() {
  OUT=$(jq -n --arg t "$1" --arg p "$2" '{tool_name:$t, tool_input:{file_path:$p}}' | "$SH" "$GUARD" 2>&1)
  RC=$?
}

t_begin "file tools: any .env or .env.* path is denied, .env.example and other files pass"
for c in "Read .env" "Read $PROJ/.env.prod" "Edit config/.env.local" "Write .env.preview" "MultiEdit .env.staging"; do
  file_hook ${c%% *} "${c#* }"
  assert_eq deny "$(decision)" "[$c]"
  assert_contains "$OUT" ".env.example" "[$c] reason"
done
for c in "Read .env.example" "Read src/env.ts" "Edit src/.envrc.ts" "Write README.md" "Glob .env"; do
  file_hook ${c%% *} "${c#* }"
  assert_eq "" "$OUT" "[$c] passes through"
done
t_end

t_begin "fails open: malformed JSON, other tools, missing command, no jq"
OUT=$(printf 'not json{' | "$SH" "$GUARD" 2>&1); RC=$?
assert_eq 0 "$RC" "malformed JSON exit"
assert_eq "" "$OUT" "malformed JSON output"
OUT=$(printf '' | "$SH" "$GUARD" 2>&1); RC=$?
assert_eq 0 "$RC" "empty input exit"
assert_eq "" "$OUT" "empty input output"
OUT=$(printf '{"tool_name":"WebFetch","tool_input":{"url":"https://example.com/.env"}}' | "$SH" "$GUARD" 2>&1); RC=$?
assert_eq "" "$OUT" "other tools pass through"
OUT=$(printf '{"tool_name":"Bash","tool_input":{}}' | "$SH" "$GUARD" 2>&1); RC=$?
assert_eq 0 "$RC" "missing command exit"
assert_eq "" "$OUT" "missing command output"
mkdir -p "$TMP/nojq" && for b in bash cat git perl sed dirname; do ln -s "$(command -v "$b")" "$TMP/nojq/$b"; done
OUT=$(printf '{"tool_name":"Bash","tool_input":{"command":"cat .env"}}' | PATH="$TMP/nojq" "$SH" "$GUARD" 2>&1); RC=$?
assert_eq 0 "$RC" "no jq exit"
assert_eq "" "$OUT" "no jq output"
t_end

t_begin "fast: < 50 ms per call on average (half plain commands, half that need the full check)"
jq -n '{tool_name:"Bash", tool_input:{command:"ls -la src"}}' >"$TMP/plain.json"
jq -n '{tool_name:"Bash", tool_input:{command:"npm run build && git add src/a.ts && git commit -m x"}}' >"$TMP/in.json"
start=$(perl -MTime::HiRes=time -e 'printf "%d", time*1000')
for f in plain in plain in plain in plain in plain in; do "$SH" "$GUARD" <"$TMP/$f.json" >/dev/null 2>&1; done
end=$(perl -MTime::HiRes=time -e 'printf "%d", time*1000')
avg=$(((end - start) / 10))
echo "     guard average: ${avg} ms"
[ "$avg" -lt 50 ] || t_fail "average ${avg} ms"
t_end

t_summary "guard.test.sh"
