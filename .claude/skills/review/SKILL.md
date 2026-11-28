---
name: review
description: Fresh-context review of the current branch or PR against its issue and AGENTS.md, then validate and resolve each finding with evidence. Same reviewer, schema and markers the factory uses. Use before merging anything.
argument-hint: "[PR number]"
---

# Review

1. **Gate first.** No `GATE PASS` on HEAD → run `/verify`. Reviewing broken code wastes a round.
2. **Review (fresh context).** `scripts/factory/review.sh` (add `--pr $ARGUMENTS` if given; with no PR yet: `--range origin/main..HEAD`). It runs the `reviewer` agent's prompt in a new headless session that hasn't seen your reasoning, posts a `factory:review` comment on the PR, and exits 0 clean · 1 findings · 3 incomplete.
   - **Exit 3 is not clean** (V1). Run it once more; if it's still incomplete, tell the human.
3. **Resolve every `action_required` finding** (V2). For each one:
   - Validate it: trace the input through the code, or write the failing test it suggests.
   - Real: fix the root cause with a test that fails without the fix. Commit `fix(#N): <what> (review r<round>.<k>)`.
   - Wrong: `false_positive` plus the trace or the passing test. By design: `intentional` plus the rule or criterion. Out of scope: `deferred` plus a `/ticket` follow-up.
   Fix everything from the round together, then run the gate once.
4. **Record.** Post the dispositions as one PR comment starting `<!-- factory:dispositions round=<r> head=<sha> -->`, with a table of id · disposition · evidence.
5. **Next round.** Run `scripts/factory/review.sh` again; it reviews only the changes since the last reviewed head. Stop when it's clean. After 2 fix rounds with `action_required` still open, stop and ask a human (V4): the issue is probably underspecified.

Recommendations are optional. Take one only if it's a one-line, obviously safe change.
