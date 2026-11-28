# Entire: what we can use, and how

The team's quick guide to [Entire](https://github.com/entireio/cli), the session-capture sponsor. The full integration and the privacy model are in `docs/entire.md`, so read its privacy section once. Status as of 2026-11-28, 18:00 GMT.

## Where Entire runs
- **Personal machines only.** A work laptop whose corporate git security tool owns the git hooks folder can't run Entire, and it shouldn't anyway: a transcript records everything the agent saw, including company tooling and your username and paths. On such a machine, keep `FACTORY_ENTIRE=0` in `factory.local`, never override `core.hooksPath`, and don't run factory workers there (their sessions wouldn't be captured).
- **Every machine proves itself** before it runs a worker (see "Set up a machine").
- **The factory is stopped** (`FACTORY_MODE=stop`) until the first proof run passes.
- **App work with the demo phone:** plug the phone (`adb` over USB) into a personal machine, so the interactive `mobile/` sessions are captured too.

## Status
| | |
|---|---|
| Config committed (`.entire/settings.json`; version pinned to 0.13.5 in `.entire/version-pin`) | done |
| Private sessions repo `ephemerallyCaden/hacksheffield-26-sessions`; all four of us can push | done |
| The public repo has no Entire refs | done |
| Event start set (`FACTORY_EVENT_START`, 14:00Z) | done |
| A real checkpoint captured (the proof run on #7) | **not yet** |
| How the Entire sponsor judges sessions | **not yet: ask them** |

## Set up a machine
```sh
# Prerequisites: gh (logged in, with write access), jq, Node, Claude Code, and Entire 0.13.5 exactly.
# `brew install --cask entireio/tap/entire` installs 0.13.5 today. Check with `entire --version`, and never upgrade mid-hack.
entire plugin install graph

git config user.name "<your name>"                                   # repo-local, in your clone
git config user.email "<username>@users.noreply.github.com"

scripts/factory/entire.sh enable      # per-clone git hooks, plus redaction of this machine's paths, username and hostname
scripts/factory/entire.sh selftest    # one real haiku session in a throwaway repo; must report a checkpoint
scripts/factory/setup.sh              # includes preflight (private sessions repo, same owner, version pin)
scripts/factory/entire.sh available   # must succeed; otherwise workers quietly run without Entire
echo "FACTORY_ENTIRE=1" >> factory.local   # make capture required, so a worker refuses to run uncaptured
```
If `enable` changes tracked files, commit them through a PR.

## Proof run (once, on the first machine that passes)
```sh
gh variable set FACTORY_MODE --body freeze    # build and review, but don't merge
scripts/factory/run.sh                        # one worker on #7 (the phase-1 contracts)
```
Then check all three. These need only `git` and `gh`, so anyone can run them:
```sh
git fetch origin && git log --remotes='origin/agent/7-*' --format='%h %(trailers:key=Entire-Checkpoint,valueonly)'   # commits carry checkpoints
git ls-remote https://github.com/ephemerallyCaden/hacksheffield-26-sessions.git | grep entire                       # checkpoints reached the private repo
scripts/factory/entire.sh tripwire && echo "public repo clean"                                                      # nothing leaked
```
All three pass → `gh variable set FACTORY_MODE --body run` and start more workers. Any fail → stop the worker and post the output in the team chat.

## Features
| Feature | What it gives us | Setup beyond capture | How to use it |
|---|---|---|---|
| **Sessions / checkpoints** | Every agent commit links to the session that wrote it; PR bodies and summaries list them | — | Automatic |
| **Review sessions** | Each review round is attached to the commit it reviewed | — | Automatic |
| **Resume** | A `needs-human` comment says how to continue the stuck agent's own session on another machine | — | Follow the comment |
| **Explain / why** | What the agent was thinking when it wrote something | — (needs Entire on your machine) | `/factory why <N>` or `scripts/factory/entire.sh explain <N>`; agents may run `entire why <file>:<line>` |
| **Graph** (code map) | Agents query a map of the code instead of reading files one by one: fewer tokens, better navigation | `entire plugin install graph` on each worker machine | Automatic for agents (`.entire/agent-guide.md`) |
| **Tokens** | Measured token use per checkpoint, for the pitch | — | `scripts/factory/entire.sh tokens [<base>..<head>]` at `/submit` |
| **Dispatch** | A local summary of the work, for demo checks and the pitch | — | `scripts/factory/entire.sh dispatch` |
| **Brain** (optional, from ~22:00) | Build agents get a memory brief of earlier work | Install the Brain plugin on worker machines, then uncomment `FACTORY_ENTIRE_BRAIN=1` in `factory.config` (a human PR). It runs a local daemon and sends transcripts to Claude for distilling. | Automatic for build agents once on |
| **Judge dry run** | Runs Entire's own hackathon judge on our repo before we submit | Go, then `go install github.com/entireio/entire-judge/cmd/entire-judge@latest` and `entire plugin install "$(go env GOPATH)/bin/entire-judge" --force`; needs the Brain plugin. Spends tokens. | `scripts/factory/entire.sh judge` at `/submit` |
| **Trails** (optional) | Entire's PR review on entire.com, as an advisory second opinion; never gates a merge | Install the Entire GitHub App on the repo, then `scripts/factory/entire.sh trails-setup` (signs in, mirrors the public code; no transcripts) | `entire trail create --title "<title>"` on a branch |
| **Search** | Hosted search across sessions | — | **Off.** It would put transcripts on entire.com. |

## Judging
- Entire's judge reads only checkpoints stored as branches (`refs/heads/entire/*`). We store them as git refs, so ask the Entire sponsor **today** how they'll read our sessions. If they need branches, publish a copy to the private sessions repo only, never the public repo.
- At `/submit`: look through a sample (`entire checkpoint list`, `entire checkpoint explain <id>`), run the token report and the judge dry run, then give the judges read access to the private sessions repo. Never make it public.

## Rules
- Never push `refs/entire/*` or `entire/*` branches to the public repo, and never `git push --mirror` or `git push --no-verify` from a clone with Entire on.
- Nobody upgrades Entire mid-hack. To change the version, change `.entire/version-pin` in a PR, then everyone reinstalls and re-runs `enable`.
- If the tripwire fires, every worker stops. A human deletes the leaked refs (`git push origin --delete <ref>`), and every machine re-runs `scripts/factory/entire.sh preflight` before restarting.

## Order
1. Proof run on #7.
2. Ask the sponsor about the judge format.
3. Install the graph plugin on every worker machine.
4. Brain on at ~22:00, if we want it.
5. At `/submit`: tokens, dispatch, the judge dry run, and judge access to the sessions repo.
