# [PROJECT NAME]

> [One sentence: what it does and who it's for]

@AGENTS.md

The house rules above apply to you. The queue, labels and review loop are specified in `docs/factory.md`.

## Stack
<!-- Fill at kickoff, then put the matching commands in factory.config -->
- Framework:
- UI:
- Data:
- External APIs: [sponsor API + anything else]
- Deploy target:

## Commands
- Dev server: `[dev command]` (binds 127.0.0.1)
- Gate (build, lint, tests, hygiene; the only way tests run): `scripts/factory/gate.sh --issue <N>`
- Queue: `scripts/factory/status.sh` · start a worker: `scripts/factory/run.sh` · details: `docs/factory.md`

## Layout
<!-- Fill after scaffolding: entry point, routes, components, contracts/, fixtures/ -->

## Sponsor API
- Key in `.env` as `[SPONSOR]_API_KEY`, read on the server only (C1)
- Docs: [link] · SDK: [install command]
- Recorded responses for tests and `DEMO_MODE=fixtures`: `fixtures/[sponsor]/` (C2, C3)

## Skills
| Skill | When |
|---|---|
| `/spec` | Hour 0: idea → `SPEC.md`, demo path, contracts, first issue list |
| `/ticket` | Any time: a sentence or `SPEC.md` → well-formed GitHub issues |
| `/tdd <N>` | Work an issue by hand, the same way the factory does |
| `/verify` | End of a feature: run the gate and report |
| `/review` | Fresh-context review of the current branch, then resolve findings |
| `/ship` | Verify → PR → review loop → merge |
| `/factory` | Board, start/freeze/stop the workers, why an issue is `needs-human` |
| `/fix` | The gate or a dev run failed: trace and fix the root cause |
| `/unstick` | You're looping or burning tokens without progress |
| `/correct` | A mistake happened twice: turn it into a lint rule, type or test |
| `/secure` | Before every deploy |
| `/submit` | Hour 20: pitch script, README, Devpost text, backup video, deploy quota |

## Working here
- Read before you edit. Don't guess what exists.
- Starting work: find the issue (`gh issue view <N>`) and follow `/tdd`. No issue? Write one with `/ticket` first, so the work is visible to the team and the factory.
- Don't run tests while building (W3). Run the gate once the feature is complete.
- Exploring unfamiliar code: `entire graph` (when Entire is on) or the `explorer` agent, rather than reading files one by one.
- Before committing: stage explicit paths, check `git diff --cached` for debug code, secrets and stray files.

## Context
- One issue per session. `/clear` between issues.
- After 2 failed corrections, stop. `/clear` and restate the problem with what you learned, or run `/unstick`.
- Long session (50+ tool calls, answers getting shorter): write the plan to `PLAN.md`, `/compact`, read it back.

## This file
Keep it under 100 lines. Anything that prevents a mistake becomes a rule in `AGENTS.md`; reference material goes in `docs/`. (One past hack's CLAUDE.md reached 929 lines, and nobody, human or agent, read it all.)

<!-- entire-agent:begin -->
<!-- Entire agent instructions are inherited through AGENTS.md. -->
<!-- entire-agent:end -->
