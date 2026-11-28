# Off the Grid (name TBD)

> A pixel-art RPG map of the paths less trodden: walk new hexes, photograph what you find, level up. A phone PWA for HackSheffield11.

@AGENTS.md

The house rules above apply to you. The queue, labels and review loop are specified in `docs/factory.md`.

## Stack
- Framework: Next.js 16.4 (App Router), React 19.3, TypeScript ~6.0 strict (not 7.x: typescript-eslint 8 needs < 6.1)
- UI: phone-first PWA; MapLibre + PMTiles pixel map (added by #5)
- Data: Zod 4 contracts in `contracts/`; Postgres via `postgres` (added by #9)
- External APIs: Gemini free tier, then Groq on a 429 (#13); Auth0 Google login (#8). Keys in `.env`, server-only (C1)
- Tests: Vitest 5 (unit, contract), Playwright 1.65 (the one demo smoke test, `e2e/demo.spec.ts`)
- Deploy target: Vultr VM behind Caddy (human-run, #22)

## Commands
- Dev server: `npm run dev` (binds 127.0.0.1; port from `PORT`, default 3000)
- Typecheck `npx tsc --noEmit` · lint `npx eslint .` (both allowed mid-build to unblock a compile error, W3)
- Gate (build, lint, tests, hygiene; the only way tests run): `scripts/factory/gate.sh --issue <N>`; demo smoke test: `scripts/factory/gate.sh --demo`
- Queue: `scripts/factory/status.sh` · start a worker: `scripts/factory/run.sh` · details: `docs/factory.md`

## Layout
- `src/app/`: routes and pages; route handlers in `src/app/api/<name>/route.ts`. `/play` is the map screen.
- `src/client/`: browser-only code. May not import `src/server/` (lint rule `server-boundary/no-server-import-in-client`, also for any `"use client"` file).
- `src/server/`: server-only code; every module starts with `import "server-only";` (lint rule `server-boundary/server-only-import`). `env.ts` reads env through Zod; `fixtures.ts` serves `fixtures/**` under `DEMO_MODE=fixtures`.
- `src/instrumentation.ts`: validates env at startup; the server refuses to start with `DEMO_MODE` unless bound to 127.0.0.1.
- `contracts/`: Zod schemas shared by issues (C3). Add a contract by adding its file, a fixture under `fixtures/<dir>/`, and the pair in `contracts/registry.ts`; `contracts/contracts.test.ts` validates every fixture.
- `fixtures/`: recorded responses and sample data. `e2e/`: the Playwright demo test (not in the Vitest suite).
- `migrations/` (#9), `pipeline/` (#4, human-run, outside lint/tsc/tests), `public/`.
- Tests sit next to the code as `*.test.ts`. Import app code as `@/…` (= `src/…`).

## AI providers
- Keys in `.env` as `GEMINI_API_KEY` and `GROQ_API_KEY`, read on the server only (C1), through `src/server/env.ts`
- Recorded responses for tests and `DEMO_MODE=fixtures`: `fixtures/ai/{gemini,groq}/` (C2, C3, #3)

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
