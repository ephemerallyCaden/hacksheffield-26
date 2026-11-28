# Entire usage log

Where and how the factory used [Entire](https://github.com/entireio/cli), entry by entry, as evidence for the pitch. Setup and the privacy model: `docs/entire.md` and `docs/entire-features.md`. Times are GMT on 28–29 Nov 2026.

## Machines
| Machine | Capture (checkpoints) | Graph (code map) | Why |
|---|---|---|---|
| Rand's Windows worker (`win-hs1`) | on | on | Personal machine; the proof run on #7 (PR #86) |
| Caden's work laptop | **off** | **on** | Its corporate git tool owns the git hooks folder, and a transcript would record company tooling. Entire 0.13.5 and the graph plugin are installed, but `entire enable` never ran here and the clone's gitignored `.entire/settings.local.json` sets `"enabled": false` (`entire status`: Project enabled, Local disabled) |

## How the graph reaches agents on a capture-off machine
- The runner adds Entire's read-only allow rules (`entire.sh allow-rules`) only when capture is on. On the work laptop, `factory.local` adds `Bash(entire graph *)` to `FACTORY_AGENT_ALLOW`, so the factory's **build and fix** calls (B, C) can query the graph. Tests (A) and review (R) calls can't there without changing `scripts/factory/`.
- `.entire/agent-guide.md` (loaded from `CLAUDE.md`) tells every agent to start code discovery with `entire graph query`, `def`, `neighbors` and `impact`.
- Interactive feature agents that the team lead spawns get the same instruction in their brief.

## Log
| Time | Where | What | Result |
|---|---|---|---|
| 20:31 | work laptop | Installed Entire 0.13.5 (matches `.entire/version-pin`) and `entire-graph` v0.6.0; capture disabled locally | `entire status`: Local disabled |
| 20:32 | work laptop, team lead | `entire graph query "where are contracts registered and validated against fixtures"` (cold) | 7.0 s (index 5.8 s): `contracts/registry.ts` `FIXTURE_CONTRACTS`, `contracts/contracts.test.ts`, `src/server/fixtures.ts` `loadFixture` |
| 20:33 | work laptop, team lead | `entire graph def loadFixture` (warm) | Full signature and body in one call, no file read |
| 20:36 | work laptop, factory | Worker `ephemerallyCaden-*` started with `Bash(entire graph *)` for build/fix calls; first issue #53 | — |
| 20:36–20:38 | work laptop, factory | #53 built tests-first and reviewed clean (PR #88, $0.39 total). Entire checkpoints: none (capture off on this machine) | Merged by hand: auto-merge hit a gh bug, #90 |
| 20:44 | work laptop, team lead | Briefed feature, debugger and reviewer agents (#32, #90, the demo-check failure) to start code discovery with `entire graph query`/`def`/`neighbors` | See their entries below |
| 20:53–20:56 | work laptop, factory | #12 built tests-first, reviewed clean (PR #94). Its agents made 17 Bash calls and 0 `entire graph` calls: the factory prompts don't mention the graph, and headless calls don't load `.entire/agent-guide.md` | Filed #92 so every role is told about and allowed the graph |
| ~20:50 | work laptop, feature agent (#90) | `entire graph query "where the runner merges a PR with gh pr merge"` → `merge_stage` (run.sh:478-501) as top hit, plus the merge tests; `entire graph neighbors --symbol merge_stage --direction out` confirmed where the branch delete belongs | Helped: found the function and its callees without reading run.sh (≈600 lines). Partial parse of gate.sh/lib.sh reported, harmless |
| ~21:00 | work laptop, debugger (demo check) | `entire graph query "gate demo temp worktree symlink FACTORY_DEP_DIRS node_modules"` → `link_deps`, the `demo()` caller, `FACTORY_DEP_DIRS` and the install tests | Helped: went straight to the bug's code path. A second query missed the demo test block (bash parse is partial), found with grep. Its suggested VERIFY command was wrong for a bash test file, ignored |
| ~21:10 | work laptop, feature agent (#92) | `entire graph def factory_role_settings`, `def factory_system_prompt` (full bodies returned); `neighbors --symbol factory_entire_on --direction in` (found both `lib.sh` callers and `entire_push` in `run.sh`) | Helped for definitions. Caller lists for `lib.sh` are incomplete (bash parses partially): `factory_call` was missed, found with grep |
| 21:25 | PR #107 (#92) | Every factory role (tests, build, review) is now allowed and told to use `entire graph` wherever the plugin is installed, with telemetry opt-outs, even with capture off | From the next worker start, factory agents on this laptop query the graph too |
| ~21:15 | work laptop, feature agent (#28) | `entire graph def redact` (full body at `entire.sh:46`); `neighbors --symbol redact --direction in` (file-level callers, confirmed the blast radius); `neighbors --symbol factory_redact` returned none (bash parse partial) | Helped for the definition and blast radius; grep for the `lib.sh` callers |
| ~21:25 | work laptop, feature agent (#101) | `entire graph def link_deps`, `query "gate demo temp worktree install deps"` (ranked `demo()` first with its full body), `neighbors --symbol missing_dep_dir --direction in` (confirmed `install_step` still uses it) | Helped; `neighbors link_deps` missed the red-proof caller (bash parse partial), found with grep |
| 21:45 | work laptop, factory | Worker restarted from a worktree at `origin/main` with #90, #92 and #101 in. Every role's settings now allow `Bash(entire graph *)` (review: `["Bash(entire graph *)", "Bash(git diff *)", …, "Read(./**)"]`), and every prompt says to start with `entire graph query` | Next factory issues on this laptop use the graph from the first call |

## What we learned
- **Graph is best at definitions and "where is the code for X".** `def` returned complete bodies and `query` ranked the right function first in every hand-run task (#90, #92, #28, #101, the demo diagnosis), with no file reads.
- **Caller lists are partial for bash.** `gate.sh` and `lib.sh` only partly parse, so `neighbors --direction in` missed some callers in the factory scripts; TypeScript sources parse fully.
- **Headless agents need to be told.** With `--setting-sources ""` the factory's agents never loaded `.entire/agent-guide.md` and made 0 graph calls on #53 and #12; #92 puts the guidance into their prompts and permissions.
