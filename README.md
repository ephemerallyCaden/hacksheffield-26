# Hackathon template: an agent factory for a 24-hour, 4-person team

You write GitHub issues with testable acceptance criteria. Workers on your laptops pick them up and send each one through the same pipeline:

1. A Claude session writes the acceptance tests and commits them first.
2. Another session builds the feature without running tests.
3. The gate runs everything once. It also proves the new tests fail without the feature.
4. A fresh reviewer that hasn't seen the code being written checks the PR against the issue and `AGENTS.md`.
5. The builder validates and fixes each finding. Rounds are capped.
6. The runner merges once the review is clean.

Anything stuck gets labelled `needs-human` with a reason.

## Prerequisites
`git` ≥ 2.30, [`gh`](https://cli.github.com) (logged in, with write access to the repo), `jq`, and [Claude Code](https://claude.com/claude-code) (`claude`). macOS or Linux.

## Kickoff (first 75 minutes)
```sh
cp .env.example .env               # sponsor keys go here; never committed
claude                             # then: /spec
```
1. `/spec`: the idea becomes `SPEC.md` (demo path, contracts, stack, issue list).
2. Scaffold the app by hand with Claude. Fill in `factory.config` (presets for Node, Next.js and Python), the stack in `CLAUDE.md`, and "What we're building" in `AGENTS.md`. Make the gate pass: `scripts/factory/gate.sh --no-red`.
3. `/ticket from SPEC.md` creates the issues.
4. `scripts/factory/setup.sh`, then everyone runs `scripts/factory/run.sh`.

The rest of the day is in [`HACKATHON.md`](HACKATHON.md).

## What's here
```
AGENTS.md                    house rules every agent and the reviewer check (W/T/C/V/P rules)
CLAUDE.md                    project context for Claude; imports AGENTS.md; keep under 100 lines
HACKATHON.md                 roles, timeline, issue-writing guide, what to do when stuck
docs/factory.md              the contract: labels, call sequence, gate, review schema, stop rules
factory.config               your stack's commands and the factory's limits
scripts/factory/
  run.sh                     a worker: pick → claim → tests → build → gate → PR → review → merge
  gate.sh                    the only place tests run (plus build, lint, red proof, hygiene)
  review.sh                  one fresh-context review round (used by run.sh and /review)
  status.sh  setup.sh  release.sh
  prompts/  schemas/         what each agent session is told, and the JSON it must return
.claude/
  agents/reviewer.md         the reviewer (also usable interactively)
  agents/explorer.md         fast read-only code search
  skills/                    /spec /ticket /tdd /verify /review /ship /factory /correct /fix /unstick /secure /submit
  hooks/guard.sh             blocks .env reads, git add -A, force pushes and mid-build test runs
  settings.json
.github/                     issue forms, PR template, CI (runs the gate)
```

## How the review loop works
It's modelled on Qodo's PR review workflow, with a Claude reviewer in place of Qodo:
- **Findings are `action_required`** (an unmet criterion, a rule violation, a bug with a concrete failure scenario, a security problem, a test that can't fail) **or `recommendation`**. Recommendations never block.
- **Validate before fixing.** Every blocking finding gets `fixed` (with a test that fails without the fix), `false_positive`, `intentional` or `deferred`, with evidence. The next round can contest a dismissal.
- **Rounds converge.** Round 1 reviews the whole PR. Later rounds review only the new changes. After 2 fix rounds, a human decides.
- **A review that didn't finish never counts as clean.**
- **A mistake seen in two PRs becomes a proposed check**: a type, lint rule or test that fails on the real mistake, rather than another line of prose.

Full details in [`docs/factory.md`](docs/factory.md).
