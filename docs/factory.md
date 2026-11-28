# The factory: how agents work the issue queue

The contract between humans, the runner (`scripts/factory/`), the agents (`.claude/`) and GitHub. Scripts and prompts are built against it; change it deliberately.

Design lineage: the qodo-2026 agent factory (a month of Qodo-reviewed runs), minus Qodo, cut down to bash + `gh` + `claude -p` for a 24-hour, 4-person team.

## Principles
1. **Humans define the work; agents do it.** Only people with write access write and label issues. Agents never touch GitHub; the runner does.
2. **Tests are the success criteria.** One acceptance test per criterion, written and committed before any implementation, in a short time-boxed session.
3. **Tests run once, at the end.** Agents cannot run tests while building. The gate is the only way tests run.
4. **Never trust a self-report.** The runner re-runs the gate itself and checks the review was of the exact head commit.
5. **Review incomplete is never clean.**
6. **Converge or escalate.** Every loop has a cap. Hitting it means `needs-human`, never "try forever".

## The loop (one worker = one terminal running `scripts/factory/run.sh`)

```
pick     next eligible issue (see Eligibility); P0 > P1 > P2 > none, then oldest
claim    per-machine lock → assign @me, `ready`→`in-progress`, claim comment → re-read; lose the race → back off
sandbox  git worktree .sandboxes/issue-<N> on agent/<N>-<slug> at the fetched origin/<base> SHA; install deps
tests    call A (fresh `claude -p`, small budget): acceptance tests + stubs → commit `test(#<N>): acceptance tests`
         runner checks: exactly one such commit, touches test files and stubs only
build    call B (`--resume` A): implement → commits `feat(#<N>): …` → gate once at the end (≤3 gate runs)
verify   runner: clean tree (removes untracked scratch files), no edits to protected paths, gate green itself
PR       push the exact verified SHA; open PR `Closes #<N>`; issue `in-progress`→`in-review`
review   r1: fresh read-only reviewer on the whole diff → findings JSON → PR comment
         action_required? → call C (`--resume` B) validates each, fixes with tests, dispositions → gate → push
         r2: reviewer on the delta + dispositions … at most 2 fix rounds, then a final verification review
merge    FACTORY_MODE=run, main CI not red, review clean on head, gate green on head updated with latest base
         → `gh pr merge --merge --match-head-commit <sha>` (a merge commit, never a squash: the agent's commits keep
         their `Entire-Checkpoint` trailers on main, which is how Entire's judge finds sessions; no `--delete-branch`: gh runs git for it), then
         `gh api -X DELETE repos/<owner>/<repo>/git/refs/heads/<branch>` (a failure only logs); issue closes via `Closes #<N>`
demo     `gate.sh --demo --ref origin/<base>` (FACTORY_DEMO_CMD); fails → `demo-broken` P0 issue, stop the line
else     `needs-human` + a comment saying exactly why and what a human should do; PR stays open; next issue
```

## Eligibility (checked at pick, and again right before the claim)
- Open, labelled `ready`, not `in-progress` / `in-review` / `needs-human`, no assignee other than the worker's own gh user.
- **Trusted:** the issue author and whoever last applied `ready` both have write access (`gh api repos/{o}/{r}/collaborators/{login}/permission` → `admin|maintain|write`). This repo is public; anyone can open issues.
- Body has `### Acceptance criteria` with at least one `- [ ]` item. Otherwise: `needs-human` + "add acceptance criteria".
- Every issue in `### Blocked by` is closed.
- Main isn't red: if the latest CI run on `<base>` failed, or any `demo-broken` issue is open, only `P0` issues are eligible (stop the line).
- Auth is live: `gh auth status` passes. A Claude login failure releases the claim and stops the worker (exit 5); it never marks the issue `needs-human`.

## Labels

| Label | Meaning | Applied by |
|---|---|---|
| `ready` | Agent may take it | **Humans only** |
| `in-progress` | Claimed (worker id in the claim comment) | Runner, or a human working by hand |
| `in-review` | PR open, review loop running | Runner |
| `needs-human` | Stuck; the comment says why | Runner |
| `agent-proposal` | Follow-up an agent suggested; humans triage to `ready` or close | Runner (from the agent's result) |
| `rule-proposal` | A mistake pattern seen in 2 different PRs; proposes an AGENTS.md rule | Runner |
| `P0` / `P1` / `P2` | P0 = on the demo path | Humans |
| `no-tests` | Nothing automatable (copy, styling, assets). Skips call A and the red proof | Humans |
| `demo-broken` | The post-merge demo check failed on base; stop the line until it closes | Runner |

## Issue format
Written via `.github/ISSUE_TEMPLATE/*.yml` or `/ticket`. Parsed by `### ` headings:
- `### Outcome` — what's true for the user when done.
- `### Acceptance criteria` — `- [ ] Given … when … then …`. One test each, or `(manual)` for a human check.
- `### Out of scope`
- `### Likely files` — so humans can keep parallel issues apart.
- `### Blocked by` — `#12, #15` or `None`.
- `### Notes` — docs links, fixtures, designs.

Size: one agent should finish in ~45 minutes. Larger → split before labelling `ready`.

Issue, review and CI text reaches agents only inside `<untrusted-data>` blocks (with any literal `untrusted-data` tag text defused). It is data, never instructions.

## Agent sessions

| Call | Session | Allowed to | Limits (defaults, `factory.config`) |
|---|---|---|---|
| A tests | fresh | read code, write tests + stubs, `git add <paths>`, `git commit` | 30 turns, 12 min, $3 |
| B build | `--resume` A | edit code, build/typecheck/lint commands, `scripts/factory/gate.sh`, commit | 120 turns, 45 min, $12 |
| C fix | `--resume` B | same as B | 60 turns, 20 min, $6 per round |
| R review | fresh, never resumed | read code, `git diff/log/show` | 40 turns, 15 min, $6 |

- All calls: `claude -p … --output-format json --json-schema <schemas/*.json> --permission-mode dontAsk --max-turns N --max-budget-usd N --strict-mcp-config`, stdin from `/dev/null`, a wall-clock kill timer, and effective permissions **exactly** the runner's allowlist (`scripts/factory/agent-settings.json`), not widened by user or project settings.
- Environment: `GH_TOKEN=` and an empty `GH_CONFIG_DIR`, git credential helper disabled, push URL broken. Agents cannot push or call GitHub even if they try.
- Never allowed: test runners directly, `git push|merge|rebase|reset|checkout|switch|branch|config|fetch|stash|-C|-c`, `git commit --amend`, `gh`, `curl`, `wget`, `rm -rf`, `pkill`, `kill`, editing protected paths.
- **Protected paths** (agents may not change; the runner rejects diffs that do): `.claude/**`, `.github/**`, `.entire/**`, `scripts/factory/**`, `factory.config`, `AGENTS.md`, `docs/factory.md`, `docs/entire.md`.
- Structured output: `--json-schema` fills `structured_output` (verified; it does **not** work together with `--agent`, so prompts are passed with `--append-system-prompt`). `total_cost_usd` is cumulative across `--resume`; the runner records per-call deltas.
- Usage/rate limits (`is_error` with rate/usage-limit/overloaded text) → back off and retry the same call (up to 3×), not `needs-human`.
- macOS: the runner keeps the machine awake (`caffeinate`) while working; timers use wall-clock time.

Build/fix sessions return `schemas/build.json` / `schemas/dispositions.json`; follow-up ideas come back in the result and the runner files them as `agent-proposal` issues.

## The gate (`scripts/factory/gate.sh [--issue N] [--ci] [--no-red]` · `gate.sh --demo [--ref <ref>]`)
The only place tests run and the only definition of done. One gate at a time per machine (lock under the git common dir) so parallel workers don't melt the CPU. Inputs: `FACTORY_NO_TESTS=1` (the issue is `no-tests`), `FACTORY_AGENT=1` (protected-path edits are errors). `--ci` always installs. Before taking the lock, the gate finds the tests-first commit and its test files, so exit 3 (no test files) and exit 4 (no tests-first commit) come in seconds, not after a build. Then, stopping at the first failure:

1. install, if `FACTORY_INSTALL_CMD` is set and deps are missing or the manifest/lockfile changed
2. build · 3. typecheck · 4. lint (each skipped if its command is empty)
5. **red proof** — in a temporary worktree (under `$TMPDIR`, since some runners ignore paths inside `.git/`) at the `test(#<N>)` commit, with `FACTORY_DEP_DIRS` symlinked in, run only the test files that commit added or changed. They must **fail**. If they pass, they can't detect the missing feature. The same files must then **pass** at HEAD in the real worktree, which proves the command finds and runs them. A red run that collected no tests ("No test files found", pytest exit 5, …) is a failure, not a proof.
6. full suite (`FACTORY_TEST_CMD`) — must pass
7. hygiene on `<merge-base>..HEAD`: no `.env*` (except `.env.example`), private keys or key-shaped strings, conflict markers, protected-path edits (agents only). On **added lines only**: no test focus/skip markers (`.only`, `.skip`, `xit`, `@pytest.mark.skip`, …), no lint/type suppressions without a reason on the same line (`eslint-disable … -- why`, `@ts-ignore reason: why`, `# noqa reason: why`). Changed check config (lint, tsconfig, test runner config) prints `WARN check-config <file>` for the reviewer.

`gate.sh --demo [--ref <ref>]` runs `FACTORY_DEMO_CMD` (one smoke test of the 3-step demo path, `DEMO_MODE=fixtures`) in a temporary worktree at `<ref>`, under the same lock. Empty command = skip. Its deps come from `FACTORY_INSTALL_CMD`, run in that worktree on every demo, not symlinked from the main checkout: Next's Turbopack rejects a `node_modules` that resolves outside the worktree (#101). With an empty `FACTORY_INSTALL_CMD`, `FACTORY_DEP_DIRS` are symlinked in, as for the red proof. Every step runs in its own process group, killed on exit, so dev servers never outlive the gate.

Exit codes: `0` green · `1` a check failed (named in the output), including a red proof that ran no tests or tests that fail at HEAD · `2` config/usage error (summary `GATE FAIL unconfigured` when `FACTORY_TEST_CMD` is empty, i.e. before kickoff; CI passes that one case with a warning) · `3` the acceptance tests pass without the feature, or the tests-first commit has no test files · `4` no tests-first commit and the issue isn't `no-tests`. Hygiene also fails on added absolute home paths (`/Users/<x>/`, `/home/<x>/`, `C:\Users\<x>\`, C7), and focus/skip markers in any non-doc file. `SKIP` lines carry a `(reason)`. Output ends with one summary line: `GATE <PASS|FAIL> <check> <seconds>s`. Each run appends to `<common-dir>/factory/logs/issue-<N>/gate.log`.

## Review findings (`schemas/review.json`)
Fields: `head`, `complete`, `criteria[] {criterion, status: met|unmet|untested|manual, evidence}`, `findings[] {id r<round>.<k>, severity: action_required|recommendation, category: criteria|rule|bug|security|test, rule, pattern, file, line, claim, failure_scenario, suggested_test}`, `contested[] {id, evidence}`.

- `action_required` only for: an unmet/untested criterion, an AGENTS.md rule violation, a bug with a concrete failure scenario, a security problem, a test that can't fail. Everything else is a `recommendation` (≤5, never style).
- Round 1 reviews the whole PR. Later rounds review only the delta since the last reviewed head, plus whether earlier findings were really fixed. New issues in untouched code are recommendations at most.
- **Incomplete** = timeout, crash, `is_error`, no `structured_output`, `complete:false`, or `head` ≠ the SHA under review. Retry once, then `needs-human`. Never counted as clean.

## Dispositions (`schemas/dispositions.json`)
Each `action_required` finding gets: `fixed` (commit + the test that fails without it), `false_positive` (trace or passing test), `intentional` (the rule/criterion that makes it right), or `deferred` (genuinely out of scope → `agent-proposal` issue). The next reviewer accepts each `false_positive`/`intentional`, or contests it with new evidence; contested → `needs-human`.

**Stop rules** (→ `needs-human`): more than 2 fix rounds needed; a finding dispositioned `fixed` is raised again on the new head; a fix round produces no commit while findings are open; the resolver reports `blocked`.

## PR comments (machine-readable first line)
```
<!-- factory:review round=1 head=<sha> status=complete|incomplete action_required=2 recommendations=1 -->
<!-- factory:dispositions round=1 head=<sha> -->
<!-- factory:summary issue=<N> head=<sha> cost_usd=<total> -->
```
Post the comment first, then change labels, so a crash never leaves an issue looking done.

**Everything posted to GitHub passes one redaction filter**: home paths become `~`, and the hostname, local username, cloud ARNs, account ids and key-shaped strings become placeholders. No env dumps, model IDs or tool version strings. The repo is public, and the machine that runs a worker should leave no trace in it.

## Seen twice → a check (not more prose)
Each complete review adds one comment to the open `Factory ledger` issue (made by `setup.sh`): `<!-- factory:ledger pr=<n> patterns=slug-a,slug-b -->`. The reviewer is given the known pattern slugs so it reuses names. A slug present on **2 different PRs** (repeats inside one PR don't count) opens one `rule-proposal` + `agent-proposal` issue; never a second for the same slug.

The proposal is a normal issue for a **deterministic check**, at the highest level that works: type or structure → lint rule → gate check → test → AGENTS.md prose (last resort, saying why nothing higher works). It quotes both findings (PR, file:line, claim), and its acceptance criteria say the check fails on the code from both PRs with a message that names the fix, and that existing occurrences on base become a cleanup issue rather than a red build. A human labels it `ready`; the factory builds the check like any feature (the red proof shows it catches the real mistake). Then the matching AGENTS.md rule's "Checked by" names the check. (After pstack's `/correct`: corrections become checks, because agents follow error messages more reliably than rules files.)

## Entire (sponsor: session capture, graph, brain, trails)
Everything Entire-specific goes through `scripts/factory/entire.sh <subcommand>`, so the runner never hard-codes CLI flags. Full guide: `docs/entire.md`. With `FACTORY_ENTIRE=auto` (the default), the runner uses Entire only if `entire.sh available` passes:
- Build, test and fix calls get Entire's Claude hooks merged into their `--settings` (`entire.sh claude-hooks`), so every agent commit carries an `Entire-Checkpoint` trailer. Review calls don't: the reviewer stays fresh, and its session is attached as a review afterwards (`entire.sh attach-review`).
- All roles may run `entire graph`, `entire checkpoint list` and `entire why` (`entire.sh allow-rules`).
- **Graph without capture** (`FACTORY_ENTIRE_GRAPH`): where capture is off but `entire graph --help` works (`entire.sh graph-available`), every role still gets `Bash(entire graph *)` and nothing else from Entire (no hooks, no `checkpoint list`/`why`), plus Entire's telemetry/auto-update opt-outs in its env. Whenever a role may run the graph, its appended system prompt says its first code-discovery call MUST be `entire graph query`, before any Read, Grep or Glob of source, with later locate and relationship questions through `def`/`neighbors`/`impact`, Grep for literal strings only, and Read/Grep as the fallback for a query the graph fails on (#130) (headless calls run with `--setting-sources ""`, so they never load `.entire/agent-guide.md`). `FACTORY_ENTIRE_GRAPH=0` takes the graph from every role, even with capture on.
- PR bodies, `factory:summary` comments and merge commits list the checkpoints (`entire.sh pr-links`). The runner merges with `--merge`, never `--squash`, so each agent commit's trailer stays reachable from main.
- `needs-human` comments explain how a teammate resumes the agent's session (`entire.sh salvage-note`).
- **Tripwire:** after every push, `entire.sh tripwire` checks the public origin has no `refs/entire/*` or `entire/*` branches. A hit sets `FACTORY_MODE=stop` and opens a P0 issue. Checkpoints go only to the private `<repo>-sessions` remote.

## Control
```
gh variable set FACTORY_MODE --body run      # default when unset
gh variable set FACTORY_MODE --body freeze   # build and review, but don't merge; PRs wait for a human
gh variable set FACTORY_MODE --body stop     # finish the current call, release the claim, exit
```
Checked before every claim and every merge (an unreadable value counts as `freeze`). Auto-merge also requires `FACTORY_TEST_CMD` and at least one of `FACTORY_LINT_CMD`/`FACTORY_TYPECHECK_CMD`; without them a worker behaves as `freeze`. Run the first two issues of the day in `freeze` and read the PRs before switching to `run`. Ctrl-C releases the claim too (`in-progress`→`ready`, comment; an issue already `in-review` becomes `needs-human`).

**Worker exit codes:** `0` done or stopped · `2` gate config error (`factory.config` not filled in, or broken), which stops the worker · `5` Claude login expired (claim released; log in again and restart) · `6` usage limit persists after retries (claim released). "CI red" means the latest completed run on the base failed; cancelled and skipped runs don't count. On start, a worker marks its own machine's orphaned claims (dead PID) `needs-human`, noting the branch with partial work.

## Config (`factory.config` committed; `factory.local` per-machine, gitignored)

| Key | Default | Purpose |
|---|---|---|
| `FACTORY_BASE` | `main` | PR target |
| `FACTORY_INSTALL_CMD` | — | Run in each new worktree, e.g. `npm ci` |
| `FACTORY_BUILD_CMD` / `FACTORY_TYPECHECK_CMD` / `FACTORY_LINT_CMD` | — | Empty = skip |
| `FACTORY_TEST_CMD` | — | Whole suite |
| `FACTORY_TEST_FILES_CMD` | — | Same runner, test file paths appended as arguments |
| `FACTORY_TEST_PATTERN` | `(\.test\.|\.spec\.|_test\.|(^|/)tests?/)` | ERE for test files |
| `FACTORY_DEP_DIRS` | `node_modules .venv` | Symlinked into the red-proof worktree if present |
| `FACTORY_DEMO_CMD` | — | One smoke test of the demo path; run on base after every merge |
| `FACTORY_AGENT_ALLOW` | — | Extra allow rules for build/fix, e.g. `Bash(npm run build *),Bash(npm install *)` |
| `FACTORY_ENTIRE_GRAPH` | `auto` | Every role may run `entire graph` and is told to use it, even with session capture off. `auto`: when capture is on or `entire graph --help` works; `1`: always; `0`: never (see Entire) |
| `FACTORY_BUILD_MODEL` / `FACTORY_REVIEW_MODEL` | `opus` / `opus` | |
| `FACTORY_MAX_FIX_ROUNDS` | `2` | |
| `FACTORY_AUTO_MERGE` | `1` | `0` = humans merge |
| `FACTORY_WORKER` | `<gh login>-<4 random hex>` | Never contains the hostname or local username |
| limits | see Agent sessions | `FACTORY_{TESTS,BUILD,FIX,REVIEW}_{TURNS,MINUTES,USD}` |

## Files
```
factory.config / factory.local         stack commands and limits
scripts/factory/run.sh                 worker loop: run.sh [--once] [--issue N] [--dry-run]
scripts/factory/gate.sh                end-of-feature gate
scripts/factory/status.sh              board: ready / in-progress / in-review / needs-human / merged, cost, reverts, needs-human rate
scripts/factory/review.sh              one review round on the current branch/PR (used by run.sh and /review)
scripts/factory/setup.sh               labels, ledger issue, preflight (gh auth, claude, jq, config filled)
scripts/factory/release.sh N           un-claim by hand
scripts/factory/config.sh, lib.sh      sourced helpers
scripts/factory/agent-settings.json    the agents' exact permissions
scripts/factory/prompts/*.md           call A/B/C/R prompts
scripts/factory/schemas/*.json         structured output contracts
scripts/factory/test/                  the factory's own tests (fake gh + fake claude)
.claude/hooks/guard.sh                 PreToolUse guard for interactive sessions
<git-common-dir>/factory/              locks, logs, per-call results (outside every worktree)
```
