# Entire usage log

Where and how the factory used [Entire](https://github.com/entireio/cli), entry by entry, as evidence for the pitch. Setup and the privacy model: `docs/entire.md` and `docs/entire-features.md`. Times are GMT on 28–29 Nov 2026.

## Machines
| Machine | Capture (checkpoints) | Graph (code map) | Why |
|---|---|---|---|
| Rand's Windows worker | on | on | Personal machine; the proof run on #7 (PR #86) |
| Caden's work laptop | **off** | **on** | Its corporate git tool owns the git hooks folder, and a transcript would record company tooling. Entire 0.13.5 and the graph plugin are installed, but `entire enable` never ran here and the clone's gitignored `.entire/settings.local.json` sets `"enabled": false` (`entire status`: Project enabled, Local disabled) |

## How the graph reaches agents
- **Factory agents (since #92, PR #107):** with `FACTORY_ENTIRE_GRAPH=auto`, every role (tests, build/fix, review) is allowed `Bash(entire graph *)` wherever the graph plugin works, even with capture off, and its appended prompt says the first code-discovery call MUST be `entire graph query`, before any Read, Grep or Glob of source, with later locate and relationship questions through `def`, `neighbors` and `impact` and Grep for literal strings only (#130; #92's softer "start with" wording was ignored). With capture off they get nothing else from Entire, plus its telemetry and auto-update opt-outs.
- **Before #92:** the runner added Entire's rules only with capture on, and headless calls (`--setting-sources ""`) never loaded `.entire/agent-guide.md`, so factory agents on a capture-off machine didn't use the graph.
- **Interactive agents:** `.entire/agent-guide.md` (imported by `CLAUDE.md`), and the team lead's brief for each feature agent, debugger and reviewer.

## Log
| Time | Where | What | Result |
|---|---|---|---|
| 20:31 | work laptop | Installed Entire 0.13.5 (matches `.entire/version-pin`) and `entire-graph` v0.6.0; capture disabled locally | `entire status`: Local disabled |
| 20:32 | work laptop, team lead | `entire graph query "where are contracts registered and validated against fixtures"` (cold) | 7.0 s (index 5.8 s): `contracts/registry.ts` `FIXTURE_CONTRACTS`, `contracts/contracts.test.ts`, `src/server/fixtures.ts` `loadFixture` |
| 20:33 | work laptop, team lead | `entire graph def loadFixture` (warm) | Full signature and body in one call, no file read |
| 20:36 | work laptop, factory | Worker started with `Bash(entire graph *)` for build/fix calls only; first issue #53 | — |
| 20:36–20:38 | work laptop, factory | #53 built tests-first and reviewed clean (PR #88, $0.39 total). Its agents used Read, Glob and `cat`, no graph. Checkpoints: none (capture off) | Merged by hand: auto-merge hit a gh bug, #90 |
| 20:44 | work laptop, team lead | Briefed feature, debugger and reviewer agents (#32, #90, the demo-check failure) to start code discovery with `entire graph query`/`def`/`neighbors` | See their entries below |
| ~20:50 | work laptop, feature agent (#90) | `entire graph query "where the runner merges a PR with gh pr merge"` → `merge_stage` (run.sh:478-501) as top hit, plus the merge tests; `neighbors --symbol merge_stage --direction out` confirmed where the branch delete belongs | Helped: found the function and its callees without reading `run.sh` (≈600 lines) |
| 20:53–20:56 | work laptop, factory | #12 built tests-first, reviewed clean (PR #94). Its agents made 17 Bash calls and 0 `entire graph` calls | Filed #92 so every role is told about and allowed the graph |
| ~21:00 | work laptop, debugger (demo check) | `entire graph query "gate demo temp worktree symlink FACTORY_DEP_DIRS node_modules"` → `link_deps`, the `demo()` caller, `FACTORY_DEP_DIRS` and the install tests | Helped: went straight to the bug's code path. A second query missed the demo test block (bash parses partially), found with grep |
| ~21:10 | work laptop, feature agent (#92) | `def factory_role_settings`, `def factory_system_prompt` (full bodies); `neighbors --symbol factory_entire_on --direction in` (both `lib.sh` callers and `entire_push` in `run.sh`) | Helped for definitions; `factory_call` was missed as a caller, found with grep |
| ~21:15 | work laptop, feature agent (#28) | `def redact` (full body at `entire.sh:46`); `neighbors --symbol redact --direction in` (file-level callers, the blast radius); `neighbors --symbol factory_redact` returned none | Helped for the definition and blast radius; grep for the `lib.sh` callers |
| ~21:25 | work laptop, feature agent (#101) | `def link_deps`; `query "gate demo temp worktree install deps"` (ranked `demo()` first with its full body); `neighbors --symbol missing_dep_dir --direction in` (confirmed `install_step` still uses it) | Helped; `neighbors link_deps` missed the red-proof caller, found with grep |
| 21:25 | PR #107 (#92) merged | Every factory role is allowed and told to use `entire graph` wherever the plugin works, even with capture off | Takes effect at the next worker start |
| 21:45 | work laptop, factory | Worker restarted from a worktree at `origin/main` with #90, #92 and #101 in. Review settings now allow `["Bash(entire graph *)", "Bash(git diff *)", …, "Read(./**)"]`, and every prompt says to start with `entire graph query` | Factory issues on this laptop use the graph from the first call |
| 22:15–22:17 | work laptop, factory | #18 (`POST /api/finds`) built, reviewed clean, **auto-merged** (PR #129, merge commit) and the post-merge demo check went green, the first fully hands-off run after #90 and #101. Every role was allowed `Bash(entire graph *)` and had #92's paragraph, but its agents made 0 graph calls (17 Bash, 13 Read, 8 Grep) | Filed #130: make the graph the mandatory first step, as the interactive guide does |
| ~22:15 | work laptop, feature agent (#126) | `entire why <file>:<line>` works even with capture off: it fetched one checkpoint ref per call from the private sessions repo (only github.com contacted, verified through a logging proxy) and showed the model, session and prompt behind `src/server/ai/classify.ts:2`. `entire checkpoint list` prints "Entire is disabled" | Graph-only machines now skip `why` (#126); the 5 fetched refs were deleted |
| 22:21 | PR #131 (#126) merged | `/entire-why` project skill: explains a line from `entire why` + checkpoint history where capture is on, from git trailers + PR history where it's off | Skills now include an `entire-*` skill for the team |
| 22:55–23:01 | work laptop, factory | #109 (rarity fixture directory), the first factory issue after #130: the tests agent's **first tool call was `entire graph query`**, and the reviewer ran one too. Built, reviewed clean, auto-merged (PR #144), demo check green | #130's manual criterion met: MUST wording works where "start with" didn't |
| 23:12–23:15 | work laptop, factory | #114 (OS grid reference on stamps): the tests agent's and the reviewer's **first call was `entire graph query`** (3 graph calls in all). Built, reviewed clean, auto-merged (PR #150), demo check green | Graph-first holds on a second issue |
| 23:28 | demo phone, spike (#6) | Expo 58 + ViroReact 3.3.0 release build placed the duck on the table on the first try; verdict posted on #6. The spike's agent used `entire graph` for repo lookups; the app lives on branch `spike/6-ar`, never merged | #9 unblocked |

## What we learned
- **Graph is best at definitions and "where is the code for X".** In every hand-run task (#90, #92, #28, #101, the demo diagnosis) `def` returned complete bodies and `query` ranked the right function first, with no file reads.
- **Caller lists are partial for bash.** `gate.sh` and `lib.sh` only partly parse, so `neighbors --direction in` missed some callers in the factory scripts.
- **Allowed isn't used; MUST is.** #18's agents had the rule and a "start with the graph" paragraph and still made 0 graph calls; interactive agents with the guide's MUST wording used it every time, so #130 makes the factory prompts MUST too. Result: on #109 and #114, the first factory issues after it, both the tests agent's and the reviewer's first tool call was `entire graph query`.
- **Headless agents need to be told.** With `--setting-sources ""` the factory's agents never loaded `.entire/agent-guide.md` and made 0 graph calls on #53 and #12; #92 puts the guidance into their prompts and permissions.
