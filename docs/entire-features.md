# Entire: what we can use, and how

The team's quick guide to [Entire](https://github.com/entireio/cli), the session-capture sponsor. The full integration and the privacy model are in `docs/entire.md`, so read its privacy section once. Status as of 2026-11-28, 18:00 GMT.

## Where Entire runs
- **Personal machines only.** A work laptop whose corporate git security tool owns the git hooks folder can't run Entire, and it shouldn't anyway: a transcript records everything the agent saw, including company tooling and your username and paths. On such a machine, keep `FACTORY_ENTIRE=0` in `factory.local` and never override `core.hooksPath`. Its workers' sessions aren't captured, so prefer a personal machine for workers.
- **Graph only, on a machine without capture.** Entire's code map (`entire graph`) reads the repo locally and installs no hooks. Install Entire and the graph plugin but never run `entire enable`, and put `{"enabled": false}` in the clone's gitignored `.entire/settings.local.json` so the repo's Claude hooks capture nothing (`entire status` shows Local: disabled). With `FACTORY_ENTIRE_GRAPH=auto` (the default) every factory agent there can then use the graph, but not `entire why`, which would fetch teammates' checkpoints from the sessions repo. Machines that mustn't touch Entire at all also set `FACTORY_ENTIRE_GRAPH=0`. Every use is logged in `docs/entire-log.md`.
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
| **Explain / why** | What the agent was thinking when it wrote something | — (needs Entire on your machine) | `/factory why <N>` or `scripts/factory/entire.sh explain <N>`; on a machine that captures, agents may run `entire why <file>:<line>` (`/entire-why`; capture-off machines use git history) |
| **Graph** (code map) | Agents query a map of the code instead of reading files one by one: fewer tokens, better navigation | `entire plugin install graph` on each worker machine | Automatic for agents (`.entire/agent-guide.md`) |
| **Tokens** | Measured token use per checkpoint, for the pitch | — | `scripts/factory/entire.sh tokens [<base>..<head>]` at `/submit` |
| **Dispatch** | A local summary of the work, for demo checks and the pitch | — | `scripts/factory/entire.sh dispatch` |
| **Brain** (install now, switch on ~22:00) | Build agents get a memory brief of earlier work | Install v0.5.1 on each worker machine now (see "Optional features"). At ~22:00, uncomment `FACTORY_ENTIRE_BRAIN=1` in `factory.config` through a human PR. It runs a local daemon and sends transcripts to Claude for distilling. | Automatic for build agents once on |
| **Judge dry run** (install now, run at `/submit`) | Runs Entire's own hackathon judge on our repo before we submit | Go plus the judge plugin, which needs Brain (see "Optional features"). Spends tokens. | `scripts/factory/entire.sh judge` |
| **Trails** (now) | Entire's PR review on entire.com, as an advisory second opinion; never gates a merge | Caden installs the Entire GitHub App on this repo only, then one person runs `scripts/factory/entire.sh trails-setup` (see "Optional features") | `entire trail create --title "<title>"` on a branch |
| **Search** | Hosted search across sessions | — | **Off.** It would put transcripts on entire.com. |

## Optional features: install
All on a personal machine with Entire already working (`entire.sh available` succeeds).

**Trails (now)**
1. **Caden (repo owner, any browser):** install the [Entire GitHub App](https://docs.entire.com/guides/repositories/github-app-access) and choose **"Only select repositories" → `hacksheffield-26`**. Not all repositories.
2. **One person, on their machine:** run `scripts/factory/entire.sh trails-setup`. It asks before sending anything, then runs `entire login` (GitHub sign-in) and `entire repo mirror add`. It mirrors only the public code; transcripts stay in the private sessions repo.
3. Try it on an open PR's branch: `entire trail create --title "<title>"`. A trail is advisory; the factory's own review still decides merges.

**Brain (install now, switch on at ~22:00)**
```sh
curl -fsSL https://raw.githubusercontent.com/entireio/entire-brain/main/scripts/get-brain.sh | bash -s -- --version v0.5.1
entire brain setup        # run inside the repo clone, not in a Brain checkout
```
Install the same version on every worker machine; machines that share a brain can't mix versions. Switching it on is the `factory.config` PR above.

**Judge (install now, run at `/submit`)**
```sh
# Needs Go (e.g. brew install go) and Brain (above)
go install github.com/entireio/entire-judge/cmd/entire-judge@latest
entire plugin install "$(go env GOPATH)/bin/entire-judge" --force
entire judge version      # post the version in the team chat; the judge has no tagged releases, so everyone should match
```
Only one machine needs the judge: the one that runs `/submit`.

## Judging
- The judge's bot can read our git-refs checkpoints from the private sessions repo, but only those whose `Entire-Checkpoint` trailer is on a commit in main. So PRs merge with a **merge commit, never a squash** (the runner does this; merge human PRs the same way). The details are in `docs/entire.md` → Judging.
- **Ask the Entire sponsor which GitHub account their bot uses,** and give it **Read** access to `hacksheffield-26-sessions`. Never make it public.
- Never resume or import a session started before 14:00Z (authenticity uses session timestamps).
- At `/submit`: look through a sample (`entire checkpoint list`, `entire checkpoint explain <id>`), run the token report and the judge dry run, then give the judges read access to the private sessions repo. Never make it public.

## Rules
- Never push `refs/entire/*` or `entire/*` branches to the public repo, and never `git push --mirror` or `git push --no-verify` from a clone with Entire on.
- Nobody upgrades Entire mid-hack. To change the version, change `.entire/version-pin` in a PR, then everyone reinstalls and re-runs `enable`.
- If the tripwire fires, every worker stops. A human deletes the leaked refs (`git push origin --delete <ref>`), and every machine re-runs `scripts/factory/entire.sh preflight` before restarting.

## Order
1. Proof run on #7.
2. Ask the sponsor about the judge format.
3. Now: the graph plugin and Brain v0.5.1 on every worker machine, the judge plugin on the `/submit` machine, and Trails set up.
4. ~22:00: switch Brain on (the `factory.config` PR).
5. At `/submit`: tokens, dispatch, the judge dry run, and judge access to the sessions repo.
