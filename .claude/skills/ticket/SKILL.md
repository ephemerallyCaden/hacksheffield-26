---
name: ticket
description: Turn a sentence, a bug report, or SPEC.md's issue list into well-formed GitHub issues the factory can work (testable acceptance criteria, scope, blocked-by, priority). Use whenever new work comes up.
argument-hint: "<what you want> | from SPEC.md"
---

# Ticket

Input: $ARGUMENTS (a sentence, a pasted bug report, or `from SPEC.md`).

An issue is the only instruction an agent gets. If it's vague, the agent guesses; if it's big, the agent drowns. Write each one so a stranger could finish it in 45 minutes and prove it with tests.

## Draft each issue
Title: imperative and user-facing (`Show live score after each answer`, not `Score component`).

Body, exactly these headings (the runner parses them, see `docs/factory.md`):
```markdown
### Outcome
What is true for the user when this is done. 1–2 sentences.

### Acceptance criteria
- [ ] Given <state>, when <action>, then <observable result>
- [ ] …(manual) for anything only a human can check, e.g. "looks right on the projector"

### Out of scope
- …

### Likely files
- src/…

### Blocked by
None   (or #12, #15)

### Notes
Docs links, fixture paths, contract names, design refs.
```

## Quality bar (check every draft)
- **Testable:** each criterion names an observable result: a response field, visible text, a file, an exit code. "Works well", "is fast" and "handles errors" aren't criteria. Say which error and what the user sees.
- **Sized:** 1–5 criteria, ≤45 agent-minutes. More than 5 criteria, or two unrelated outcomes, means split it.
- **Independent:** compare "Likely files" with open `ready`/`in-progress` issues (`gh issue list --label ready --label in-progress --json number,title,body`). Overlap means add `Blocked by` or merge the issues.
- **Grounded:** if it calls an external API, the Notes point at a recorded fixture or the contract. If there isn't one yet, the first issue to write is "record fixture for X".
- **Bugs:** Outcome = the expected behaviour. The first criterion is "a regression test reproduces: <steps> → <wrong result>".
- `no-tests` label only for pure copy, styling or asset changes. Everything else gets tests.
- Priority: `P0` if it's on the demo path, `P1` if it's needed for the pitch, `P2` otherwise.

## Create
Show all drafts in one message and ask for approval (AskUserQuestion: create all / edit / cancel). Then for each:
```sh
gh issue create --title "<title>" --body-file <tmpfile> --label ready --label P1
```
Create blockers first so the numbers in `Blocked by` are real. Report the created numbers and the order workers will pick them in (`scripts/factory/run.sh --dry-run`).

Only create issues labelled `ready` when a human on the team has approved them in this session. Agents never apply `ready`.
