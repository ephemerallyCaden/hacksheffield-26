# Hackathon playbook (24 hours, 4 people, an agent factory)

Humans decide what to build and judge whether it works. Agents build it. Each GitHub issue is one unit of work: written by a human, built tests-first by an agent, reviewed by a fresh agent, merged by the runner. Your job is to keep the queue full of good issues and keep the demo path working.

## Roles
| Role | Does | Rotate |
|---|---|---|
| **Ticket lead** | Writes and splits issues (`/ticket`), triages `needs-human` and `agent-proposal`, decides `rule-proposal`s | every 4–6 h |
| **Demo owner** | Runs `main` every 2 hours and clicks the demo path; files what breaks as `P0` issues; owns deploy and the pitch | fixed |
| **Builders** (everyone, including the two above) | Each runs one worker (`scripts/factory/run.sh`) and takes the work agents are bad at by hand (`/tdd`): UI feel, sponsor integration that needs taste, anything `needs-human` | — |

## Timeline
Hours count from the official hacking start. For a longer or shorter window, stretch the middle, not the first 4 hours or the last 6.

| Hour | What | Who |
|---|---|---|
| 0:00–0:30 | Idea locked. `/spec` → `SPEC.md`: demo path, contracts, stack, project rules, issue list. **Hard stop at 0:30**: one spec, no design-doc revisions. | All |
| 0:00–0:15 | **Entire on** (after the official start, never before): `scripts/factory/entire.sh enable` once, commit; everyone `entire.sh selftest` | One + all |
| 0:30–1:15 | **Scaffold by hand** (one person with Claude): app skeleton, server/client import boundary, lint and typecheck, one passing test, a demo smoke test of the 3 steps against fixtures (`FACTORY_DEMO_CMD`), `factory.config` filled, CLAUDE.md and `AGENTS.md` sections filled, CI green. Push to `main`. | One |
| 0:30–1:15 | Record sponsor API fixtures (real responses → `fixtures/`) with a one-off real-key smoke call, write `contracts/`, `/ticket from SPEC.md` | Others |
| **2:00 gate** | Spec, issues and contracts exist; `scripts/factory/setup.sh` done; one worker per person running in `FACTORY_MODE=freeze`. Read the first 2 PRs together, fix the issue-writing or config, then `FACTORY_MODE=run`. | All |
| **4:00 gate** | **Walking skeleton:** the demo path runs end to end on `main`, ugly but real. If not, nothing else gets `ready` until it does. | Demo owner |
| every 2 h | **Demo check** on `main` (Demo owner). **Queue check** (Ticket lead): `needs-human` cleared, at least 2 `ready` issues per worker, rule proposals decided. | 10 min |
| 8:00 | **Entire Brain on** if the team agrees (`FACTORY_ENTIRE_BRAIN=1`, see `docs/entire.md`): agents get a memory brief of earlier work. |  |
| 8:00 | **Re-plan.** Close or demote P2s that won't make it. Is the wow moment working yet? If not, it's the only P0. | All, 15 min |
| 16:00 | **Feature freeze.** Only `P0` bugs and demo polish get `ready`. | Ticket lead |
| 18:00 | `gh variable set FACTORY_MODE --body freeze`. The Demo owner merges by hand. `/secure`, then deploy, then test on the production URL. | Demo owner |
| 20:00–22:00 | `/submit`: pitch script, README, Devpost text, licence, deploy quota. Record a backup video. Rehearse with `DEMO_MODE=fixtures` and Wi-Fi off. | All |
| 22:00–24:00 | `FACTORY_MODE=stop`. Buffer, rehearse, submit. | All |

## Writing issues that agents finish
The issue is the whole brief. A bad issue costs a full build and review cycle and ends in `needs-human`.

| Bad | Good |
|---|---|
| "Add leaderboard" | Outcome: players see the top 10 scores after each round. Criteria: Given 12 saved scores, when GET `/api/leaderboard`, then 10 entries sorted by score desc · Given the round ends, when the results screen renders, then it shows the player's rank |
| "Handle errors" | Given the sponsor API times out, when the user submits, then they see "Couldn't reach X, using sample data" and the fixture result |
| "Make it look nice" (manual) | label `no-tests`, one criterion `(manual)`: the results card matches `design/results.png` on the projector |
| One issue with 9 criteria | Three issues with 3 criteria each, and `Blocked by` where one needs another |

Rules of thumb: 1–5 criteria, ≤45 agent-minutes, observable results, no two parallel issues editing the same files, contracts and fixtures before the issues that use them. `/ticket` checks all of this.

## Running workers
```sh
scripts/factory/setup.sh          # once per repo: labels, ledger issue, preflight
scripts/factory/run.sh            # one per terminal; leave it running
scripts/factory/run.sh --dry-run  # what would it pick, and why
scripts/factory/status.sh         # the board
gh variable set FACTORY_MODE --body run|freeze|stop
```
- **One worker per person** to start. Add a second only if your machine and Claude plan keep up; the gate runs one at a time per machine anyway.
- **Plug in your laptop.** The runner keeps it awake while working (`caffeinate`), but a closed lid still sleeps.
- **Rough cost per issue** (qodo-2026 calibration): about $3 for a well-sized issue, $13+ for one that's too big. Watch `status.sh`. If issues regularly take more than 2 fix rounds, the issues are too big.
- **Your own Claude session is separate.** Interactive work uses the same rules: `/tdd <N>` claims the issue so no worker takes it.

## When something is stuck
`/factory why <N>` explains it. The usual causes:
| Symptom | Fix |
|---|---|
| `needs-human: no acceptance criteria` | Rewrite with `/ticket`, remove `needs-human`, add `ready` |
| `blocked: needs <key/decision>` | Answer in a comment, relabel `ready` |
| Gate failed 3× | Usually config or environment: run `scripts/factory/gate.sh` yourself |
| Review didn't converge | The issue is too big or vague. Split it, or finish `agent/<N>-…` by hand |
| Main CI red | Stop the line: only `P0` issues are picked until someone fixes main. Do that first |

## One codebase, decided pivots
- **No side prototypes.** Mockups and experiments are issues in the real app, behind a flag if needed. One past team spent 4 hours porting a standalone prototype back in.
- **Pivots are decisions.** Changing the core loop needs a `decision` issue that the whole team agrees on (5 minutes, in person). It closes or rewrites the affected issues. A pivot by drift wastes the work in flight.
- **Deploy on demand, not on every merge.** The factory merges a lot, and hosting free tiers cap deploys (one team hit Vercel Hobby's 100-a-day limit). Deploy from the Demo owner's command at each demo check.

## Demo-first
Build what the judges see, in this order: the demo path with fixture data → one real end-to-end flow → the sponsor API on the demo path → loading and error states on the demo path → everything else. Don't build auth, admin, CRUD for things nobody demos, or responsive layouts for screens the judges won't see. Tests aren't optional: they're the acceptance criteria. They're also small (T4), so they cost minutes, not hours.

## Speed rules
- `/clear` between issues. One issue per session.
- After 2 failed corrections, `/clear` and restate, or `/unstick`.
- Paste screenshots for UI work.
- Five minutes of talking to a teammate beats thirty minutes of fighting an agent.

## Sponsor API quick reference
<!-- Fill at kickoff: the 2–3 calls on the demo path -->
- Key: `.env` → `[SPONSOR]_API_KEY` (server-side only, C1) · SDK: `[install]` · Docs: [link]
- Fixtures: `fixtures/[sponsor]/` recorded from real calls (C3). `DEMO_MODE=fixtures` replays them (C2).
- Limits: [rate/usage caps]. Check the dashboard at every demo check.
