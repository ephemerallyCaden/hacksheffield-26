---
name: correct
description: An agent (or a teammate) made a mistake you've corrected before. Turn the correction into a deterministic check - a type, lint rule, gate step or test that fails on the real mistake - instead of another line of prose. Also use to work a rule-proposal issue.
argument-hint: "<what went wrong, or a rule-proposal issue number>"
---

# Correct

Input: $ARGUMENTS. Adapted from Lauren Tan's `pstack` `/correct`: corrections become checks, because agents follow a failing check's error message far more reliably than a rule in a markdown file.

1. **Name the class of mistake**, not the instance: "API keys read in client components", not "key in Leaderboard.tsx". Find the real examples: the PRs, files and lines (`gh issue view` for a `rule-proposal`; `git log -S` / grep otherwise). It counts once it has happened twice.
2. **Pick the highest level that can catch it:**
   1. **Structure or types:** make the wrong thing impossible to write (a server-only module, a branded type, a required parameter).
   2. **Lint rule:** `no-restricted-imports`, `no-restricted-syntax`, a small custom rule, or a ruff/semgrep rule. The error message must **name the fix**: "Read keys in src/server/env.ts, not in client code (AGENTS.md C1)".
   3. **Gate check:** a grep-level check in the gate, for things lint can't see. Note: `scripts/factory/` is protected, so a human makes that change.
   4. **Test:** a test that pins the behaviour.
   5. **Prose in AGENTS.md:** last resort. Say why nothing above works.
3. **Write it as an issue** with `/ticket`. The acceptance criteria are:
   - Given the code from <PR/file:line>, when <check> runs, then it fails with a message that names the fix.
   - Given current main, when <check> runs, then any existing occurrences are listed in a cleanup issue rather than turning the build red. New occurrences fail; old ones get fixed separately.
   The red proof then shows the check really catches the past mistake.
4. **After it merges:** update the AGENTS.md rule's "Checked by" to name the check, and cut the prose down to one line.
