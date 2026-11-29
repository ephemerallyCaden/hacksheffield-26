# Off the Grid (name TBD)

> A pixel-art RPG of the paths less trodden: walk somewhere new, press Interact on the "!" objects in AR (never the camera app, P2), and they develop into creatures called Locals. An Android app for HackSheffield11.

@AGENTS.md

The house rules above apply to you. The queue, labels and review loop are specified in `docs/factory.md`.

## Stack
- Framework: Next.js 16.4 (App Router), React 19.3, TypeScript ~6.0 strict (not 7.x: typescript-eslint 8 needs < 6.1)
- App: Android-only native app in `mobile/`: Expo SDK 58, ViroReact 3.3.0 (ARCore, `ViroObjectDetector`), Skia for the hand-drawn hex map (`mobile/src/map/`, assets from `npm run map:demo`, #16; the ~12% of Sheffield a fresh install starts explored from `npm run map:seed`, #396). Versions and the fallback stack are in `SPEC.md` → Architecture.
- Web: the Next.js app is the API backend. The read-only `/live` map (#30, phase 4) isn't built
- Data: Zod 4 contracts in `contracts/`, shared with the app; Postgres via `postgres` (#6)
- External APIs: none in a find (see AI providers). Auth0 Google login (#29, phase 4) isn't built. Keys in `.env`, server-only (C1)
- Tests: Vitest 5 (unit, contract), Playwright 1.65 (the one demo smoke test, `e2e/demo.spec.ts`)
- Deploy target: Vercel (`https://off-the-grid-xi.vercel.app`), Vultr VM behind Caddy as the fallback (human-run, `docs/deploy.md`); the app is a sideloaded APK

## Commands
- Dev server: `npm run dev` (binds 127.0.0.1; port from `PORT`, default 3000)
- Typecheck `npx tsc --noEmit` · lint `npx eslint .`; for the app, `npm --prefix mobile run typecheck` · `npm --prefix mobile run lint` (all allowed mid-build to unblock a compile error, W3). `mobile/src/**/*.test.ts` logic tests run in the root Vitest suite and must not import `react-native`
- Gate (build, lint, tests, hygiene; the only way tests run): `scripts/factory/gate.sh --issue <N>`; demo smoke test: `scripts/factory/gate.sh --demo`
- Queue: `scripts/factory/status.sh` · start a worker: `scripts/factory/run.sh` · details: `docs/factory.md`

## Layout
- `mobile/`: the Android app (#2). App work is interactive (human + Claude + the phone); the gate can't see native breakage.
- In `mobile/src/`: `feel/` plays each beat of a find as a haptic and a sound (#288); `shop/` is the district shop's state (#234); `api/request.ts` sends a JSON API call with the identity headers and a 10 s timeout, its failures as `ApiError` (the shop's calls use it).
- `src/app/`: route handlers in `src/app/api/<name>/route.ts`. The demo smoke test (`e2e/demo.spec.ts`) drives `POST /api/finds` → `GET /api/me` (#47).
- `src/client/`: browser-only code. May not import `src/server/` (lint rule `server-boundary/no-server-import-in-client`, also for any `"use client"` file).
- `src/server/`: server-only code; every module starts with `import "server-only";` (lint rule `server-boundary/server-only-import`). `env.ts` reads env through Zod; `fixtures.ts` serves `fixtures/**` under `DEMO_MODE=fixtures`.
- `src/instrumentation.ts`: validates env at startup; the server refuses to start with `DEMO_MODE` unless bound to 127.0.0.1.
- `contracts/`: Zod schemas shared by issues (C3). Add a contract by adding its file, a fixture under `fixtures/<dir>/`, and the pair in `contracts/registry.ts`; `contracts/contracts.test.ts` validates every fixture.
- `fixtures/`: recorded responses and sample data. `e2e/`: the Playwright demo test (not in the Vitest suite).
- `migrations/` (#6), `pipeline/` (#15, human-run, outside lint/tsc/tests), `public/`.
- `tools/creatures/` + `design/creatures/`: the creature GLB pipeline (#26) and `/creatures` skill; see `design/creatures/README.md`. Moodboards (`design/moodboard/`, `design/creatures/input/moodboard/`) are gitignored.
- `tools/detector/`: how the "!" detector model is made and checked (#228, #310). `tools/sfx/`: the find's synthesized sounds, `npm run sfx:build` (#288).
- `tools/db/seed-demo.mjs`: `npm run db:seed-demo` migrates, then adds about 30 demo players to `DATABASE_URL` for the leaderboard (#370); `-- --device <id>` also starts that phone mid-game (#398); `-- --remove` deletes exactly the seeded rows.
- Tests sit next to the code as `*.test.ts`. Import app code as `@/…` (= `src/…`).

## AI providers
- No find reaches an AI: the server resolves the species or family a detector-placed "!" names (#307, #310), and any other marker is a miss (#347). The Gemini identify, then Groq on a 429 (#7), stays in `src/server/ai/classify.ts` with its tests, but nothing calls it
- Its keys, `GEMINI_API_KEY` and `GROQ_API_KEY`, are optional and read on the server only (C1), through `src/server/env.ts`
- Its recorded responses, for its tests: `fixtures/ai/{gemini,groq}/` (C2, C3, #5)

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
| `/entire-why <file:line\|symbol>` | Why is this code like this: the decision, PR, issue and session behind it, from Entire checkpoints (git history fallback) |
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
