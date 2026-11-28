---
name: spec
description: Hour 0. Interview the team and turn the idea into SPEC.md (demo path, contracts, stack, project rules, first issue list), then hand off to /ticket. Use at hackathon kickoff.
---

# Spec

Turn the idea into something the factory can build in parallel. Aim to finish in 30 minutes.

## 1. Interview (AskUserQuestion, 5–8 questions, multiple choice where possible)
- Who is the user, and what's their pain, in one sentence?
- **The demo path**: the 3 steps a judge sees, in order. This is the only path that must be perfect.
- The wow moment, and which sponsor API capability makes it possible.
- What data flows through the system, and where does it come from?
- Stack: propose one the team already knows (fewest new tools wins). Confirm the test runner.
- Hard constraints: hardware, offline venue Wi-Fi, prize-track rules.

## 2. Write `SPEC.md`
```markdown
# [Project]
## One-liner
## Demo path (P0)
1. [action] → [what the judge sees]
2. …
3. [wow moment]
## Screens / surfaces
## Architecture
user → [frontend] → [backend route] → [sponsor API / data] (one line per hop)
## Contracts
Shared interfaces two or more issues depend on (C3). For each: name, fields with types, which issues use it.
Sponsor calls to record as fixtures first: [endpoint] → fixtures/[sponsor]/[name].json
## Project rules (candidates for AGENTS.md → P)
2–4 rules that protect what makes this product trustworthy or impressive.
## Out of scope
## Issue list
Vertical slices, each ≤45 agent-minutes, each with outcome, 1–5 acceptance criteria, likely files, blocked-by.
Order: #1 scaffold (human-run, interactive) → contracts + fixtures → demo-path slices (P0) → the rest (P1/P2).
## Team
Who writes tickets and triages `needs-human`, who runs workers, who owns the demo and deploy.
```

## 3. Check before presenting
- Every demo-path step is covered by at least one P0 issue.
- No two issues that could run in parallel share "likely files", unless one blocks the other.
- Every shared type is in Contracts, and the issues that use it are blocked by the contract issue.
- Each criterion is observable from outside the code (a response, visible text, a file), so it can be one test.

## 4. Hand off
Present the spec and apply changes. This whole skill has a hard stop at 30 minutes: one spec, not a series of design revisions (a past team spent 7.5 hours revising design docs before building). Then:
1. Fill "What we're building" in `AGENTS.md` and the stack in `CLAUDE.md`. Add the agreed project rules to `AGENTS.md` → P. Prefer rules a lint rule or test can enforce (`/correct`).
2. Run `/ticket from SPEC.md` to create the issues.
3. **The scaffold is done by a human with Claude, interactively, before any worker starts.** It's the foundation every agent will copy, so it has to be right:
   - the app skeleton, with the server/client split and an import-boundary lint rule (C1)
   - lint and typecheck configured, which the factory requires before it will auto-merge
   - one real passing test, so the test runner, `FACTORY_TEST_CMD` and `FACTORY_TEST_FILES_CMD` are proven
   - `DEMO_MODE=fixtures` wiring and one demo smoke test that walks the 3 demo-path steps (`FACTORY_DEMO_CMD`), even if the steps are still stubs
   - `contracts/` with a test that validates each recorded fixture against its contract (C3)
   - `.sandboxes/` excluded from every tool that globs the repo (test runner, tsconfig, linter), so agents' half-built worktrees never leak into a run on main
   - `factory.config` filled in, `scripts/factory/gate.sh --no-red` passing, and CI green on `main`
