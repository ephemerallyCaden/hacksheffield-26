# Hackathon template: an agent factory for a 24-hour, 4-person team

You write GitHub issues with testable acceptance criteria. Workers on your laptops pick them up and send each one through the same pipeline:

1. A Claude session writes the acceptance tests and commits them first.
2. Another session builds the feature without running tests.
3. The gate runs everything once. It also proves the new tests fail without the feature.
4. A fresh reviewer that hasn't seen the code being written checks the PR against the issue and `AGENTS.md`.
5. The builder validates and fixes each finding. Rounds are capped.
6. The runner merges once the review is clean.

Anything stuck gets labelled `needs-human` with a reason.

## Judging our Entire trace
Every agent session behind this project was recorded with [Entire](https://github.com/entireio/cli) and linked to the commits it produced. Here's where to find it and how to read it.

- **Where the sessions are:** checkpoints are stored as git refs (`refs/entire/checkpoints/*`) in the private repo `ephemerallyCaden/hacksheffield-26-sessions`, not in this public repo, because transcripts contain tool output and local paths. Judges get **Read** access: tell us your GitHub account.
- **How they link to the code:** each agent commit carries an `Entire-Checkpoint: <id>` trailer. PRs merge with a merge commit, never a squash (the repo doesn't allow squash merges), so the trailers stay on `main`. Each factory PR lists its checkpoints as `entire checkpoint explain <id>` links.
- **The stock judge path:** with Read access, `entire judge add https://github.com/ephemerallyCaden/hacksheffield-26` works as it is. The committed `.entire/settings.json` names the sessions repo, so Brain fetches the checkpoints with your credentials. It finds every checkpoint whose trailer is on a commit in `main`.
- **Every checkpoint, trailer or not:**
  ```sh
  entire judge add https://github.com/ephemerallyCaden/hacksheffield-26 --dir subs --build=false
  git -C subs/ephemerallyCaden_hacksheffield-26 fetch https://github.com/ephemerallyCaden/hacksheffield-26-sessions.git 'refs/entire/checkpoints/*:refs/entire/checkpoints/*'
  ENTIRE_REPO_ROOT=$PWD/subs/ephemerallyCaden_hacksheffield-26 entire brain refresh sessions
  entire judge run subs/ephemerallyCaden_hacksheffield-26 --started-at 2026-11-28T14:00:00Z
  ```
- **Timeline:** hacking started at 14:00 UTC on 28 November. The first two commits (11:17 and 13:07 UTC) are the agent-factory template we brought with us: house rules, the runner and gate scripts, and no product code. Entire was switched on at 15:25 UTC, and every captured session comes after the start.
- **Coverage:** not every commit has a checkpoint. Commits made on machines that couldn't run Entire have none, but their PRs and issues still show how the work was done.
- **The Entire features we used:**
  - session capture with commit linking;
  - factory review rounds attached to the commit they reviewed;
  - Graph as every agent's first step in finding code;
  - Brain briefs, recall and saved decisions;
  - the `entire-why` skill (`.claude/skills/entire-why/`);
  - an entire.com mirror for Trails reviews.

  The details are in [`docs/entire-log.md`](docs/entire-log.md), [`docs/entire.md`](docs/entire.md) and [`docs/entire-features.md`](docs/entire-features.md).

## Prerequisites
`git` ≥ 2.31, [`gh`](https://cli.github.com) (logged in, with write access to the repo), `jq`, [Claude Code](https://claude.com/claude-code) (`claude`), and [Entire](https://github.com/entireio/cli) (`entire`, the version in `.entire/version-pin`). macOS or Linux.

Collaborators need **Write** access to this repo and to the private `<repo>-sessions` repo, where agent sessions are stored.

In your clone, set the identity you want on commits and session checkpoints. A global work identity would otherwise be stamped on every checkpoint: `git config user.name "<you>" && git config user.email "<you>@users.noreply.github.com"`.

## Kickoff (first 75 minutes)
```sh
cp .env.example .env               # sponsor keys go here; never committed
claude                             # then: /spec
```
1. `/spec`: the idea becomes `SPEC.md` (demo path, contracts, stack, issue list).
2. Scaffold the app by hand with Claude. Fill in `factory.config` (presets for Node, Next.js and Python), the stack in `CLAUDE.md`, and "What we're building" in `AGENTS.md`. Make the gate pass: `scripts/factory/gate.sh --no-red`.
3. `/ticket from SPEC.md` creates the issues.
4. **Entire, after the event starts:** one person runs `scripts/factory/entire.sh enable` and commits `.entire/settings.json` and `.claude/settings.json`. Everyone else installs the pinned `entire` version and runs `scripts/factory/entire.sh selftest`. Sessions captured before the start count against you with the judge, so don't enable it early. Details: [`docs/entire.md`](docs/entire.md).
5. `scripts/factory/setup.sh`, then everyone runs `scripts/factory/run.sh`.

The rest of the day is in [`HACKATHON.md`](HACKATHON.md).

## What's here
```
AGENTS.md                    house rules every agent and the reviewer check (W/T/C/V/P rules)
CLAUDE.md                    project context for Claude; imports AGENTS.md; keep under 100 lines
HACKATHON.md                 roles, timeline, issue-writing guide, what to do when stuck
docs/factory.md              the contract: labels, call sequence, gate, review schema, stop rules
docs/demo.md                 run the phase-1 demo: server, phone over USB, reset between runs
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
