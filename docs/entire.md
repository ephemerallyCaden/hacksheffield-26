# Entire in this template

[Entire](https://github.com/entireio/cli) records every agent session (the prompts, the tool calls and the reasoning) and links it to the commits it produced. This template wires it into the factory so each PR shows how it was built, a teammate can resume a stuck agent's session, agents navigate code with a code map instead of reading files one by one, and the pitch can show measured token use.

Everything goes through `scripts/factory/entire.sh <subcommand>`. With `FACTORY_ENTIRE=auto` (the default), the factory uses Entire on any machine where it's installed and enabled, and works without it elsewhere. The code map is separate: with `FACTORY_ENTIRE_GRAPH=auto` (the default), agents use `entire graph` wherever it works, even where session capture is off (see Graph below).

## Privacy model: read this first
- **Transcripts contain everything an agent saw**: file contents, command output, and your machine's home path on every line. Entire redacts secret-shaped strings, but **never path fields**, and no setting changes that.
- So checkpoints go **only** to the private `<repo>-sessions` repo (same owner as this repo), never to the public origin. Entire's own public CLI repo works the same way.
- `entire.sh preflight` refuses to run if the sessions repo isn't private, isn't owned by the same account as origin (Entire would fall back to pushing to origin), or isn't the repo `entire status` reports.
- **Before and after every push:** the runner runs `entire.sh preflight` before pushing, because Entire's own git hooks fire on every push. Afterwards, `entire.sh tripwire` checks the public origin has no `refs/entire/*` or `entire/*` branches, and fails closed if origin can't be listed. A hit stops every worker (`FACTORY_MODE=stop`) and opens a P0 issue. Then a human deletes the refs (`git push origin --delete <ref>`) and every machine re-runs `preflight` before restarting.
- **Never** `git push --mirror` or `git push --no-verify` from a clone with Entire enabled. Both bypass the guards.
- **Identity:** checkpoint commits use your git identity and your signing key. Set a repo-local name and email before enabling. `sign_checkpoint_commits` is off.
- **Network:** telemetry and auto-update are off (`ENTIRE_TELEMETRY_OPTOUT=1`, `ENTIRE_NO_AUTO_UPDATE=1`). The commands that upload to entire.com (`login`, mirror, Trails, `search`, `dispatch` without `--local`) only run through explicit `entire.sh` subcommands that ask first.
- **Neutral paths, if you care:** run in a dev container (`/workspaces/<repo>`) or as a neutral OS user, and your real username never appears in a transcript.
- Machines that mustn't leave traces don't run Entire at all. Set `FACTORY_ENTIRE=0` and `FACTORY_ENTIRE_GRAPH=0` in `factory.local` (with only `FACTORY_ENTIRE=0`, agents still run the local `entire graph` if it's installed).

## Kickoff (after the official start; never before)
Sessions captured before the event starts count against you with the judge. Set `FACTORY_EVENT_START` in `factory.config` (e.g. `2026-11-28T14:00:00Z`); `enable` refuses to run before it.
```sh
# everyone: install the Entire version in .entire/version-pin (or agree one; the first enable writes it)
git config user.name "<you>" && git config user.email "<you>@users.noreply.github.com"   # repo-local; a global identity is refused

# one person, once (the private sessions repo must exist, with the same owner as origin)
gh repo create <owner>/<repo>-sessions --private          # skip if it exists
scripts/factory/entire.sh enable     # enables Entire (git-refs, private remote, telemetry off), writes settings, sets up the code map
git add <the files it lists> && git commit -m "chore: enable Entire session capture" && git push
# if enable warned that the graph plugin is missing: entire plugin install graph, then enable again

# everyone else, after pulling
scripts/factory/entire.sh enable     # git hooks and .entire/settings.local.json are per clone
scripts/factory/entire.sh selftest   # one real haiku `claude -p --setting-sources ""` in a throwaway repo; checks the commit got a checkpoint
scripts/factory/setup.sh             # includes entire.sh preflight
```
`enable` writes the committed `.entire/settings.json` (no identity in it): manual-commit strategy, git-refs checkpoints, the private checkpoint remote, commit linking `always`, telemetry off, unsigned checkpoint commits, images dropped, PII redaction on. It also writes the per-clone, gitignored `.entire/settings.local.json`, holding the checkpoint remote again plus redaction rules for this machine's home path, username and hostname (never committed, because they identify the machine). It sets `gc.auto 0` and runs `entire graph setup`, which adds managed blocks to `AGENTS.md`/`CLAUDE.md`. It's idempotent.

**Agents only use Entire after the integration is proven.** `entire.sh available` stays false until the checkpoint remote is origin's `<repo>-sessions` on git-refs, so a half-configured clone never captures sessions that could leak.

## What each part of Entire does here
| Entire | Where it shows up | Who |
|---|---|---|
| **Sessions / checkpoints** | Every factory and interactive commit carries an `Entire-Checkpoint` trailer. PR bodies, `factory:summary` comments and merge commits list them (`entire.sh pr-links`). PRs merge with a merge commit, never a squash, so the trailers stay on main. | automatic |
| **Review sessions** | Each review round is attached to the head commit as a review (`entire.sh attach-review`), so the history shows who checked what. | automatic |
| **Resume** | A `needs-human` comment says how to continue the agent's own session on another machine (`entire.sh salvage-note`). | humans |
| **Explain / why** | `/factory why <N>` reads the agent's last checkpoint (`entire.sh explain <N>`, humans only, since `explain` can reach entire.com or spend tokens). Where capture is on, agents may run `entire why <file>:<line>` and `entire checkpoint list` to find out why code is the way it is; `/entire-why` wraps them, with a git-history fallback. | humans, agents |
| **Graph** | A local code map. Tests, build, fix and review agents may run `entire graph …`, and their system prompt tells them to start code discovery with `entire graph query`, then `def`/`neighbors`/`impact`, instead of reading files one by one: fewer tokens, better navigation. `FACTORY_ENTIRE_GRAPH=auto` (the default) grants it wherever capture is on or `entire graph --help` works (`entire.sh graph-available`), so machines without capture still get it, and only it: no hooks, no `checkpoint list` or `why` (`why` would fetch teammates' checkpoints from the sessions repo, even with capture off). `1` grants it always, `0` never. | agents |
| **Tokens** | `entire.sh tokens` plus the runner's per-call cost: the token-efficiency evidence for the pitch. | `/submit` |
| **Dispatch** | `entire.sh dispatch`: a local summary of the work, for demo checks and the pitch. | humans |
| **Brain** (opt-in, from hour ~8) | `FACTORY_ENTIRE_BRAIN=1` lets build agents ask for a memory brief of earlier work. It runs a local daemon, and distilling sends transcripts to Claude. | agents |
| **Trails** (optional) | Entire's PR replacement, with evaluator agents. Needs `entire login`, a mirror on entire.com and the Entire GitHub App. Use it as an advisory second review if the team signs up (`entire.sh trails-setup`). It never replaces the factory's review. | humans |
| **Search** (optional) | Hosted search across sessions. Needs login and a mirror. | humans |
| **Judge** | A dry run of Entire's hackathon judge on our own repo (`entire.sh judge`). | `/submit` |

## Judging
- How the judge finds our sessions (entire-judge `main`, Brain v0.5.1, CLI v0.13.5):
  - `entire judge add <url>` clones the public repo and fetches only `refs/heads/entire/*`, where it finds none.
  - It then builds a brain. Because our committed `.entire/settings.json` names the checkpoint remote, the judge's own CLI fetches `refs/entire/checkpoints/*` from the private sessions repo with **the judge's git credentials**. That works only because both repos have the same owner.
  - It only lists checkpoints whose `Entire-Checkpoint` trailer is on a commit reachable from main, at most 500 commits and one checkpoint per commit. That's why PRs merge with `--merge`, never `--squash`.
- Converting to the branch format is impossible: our ULID checkpoint ids are only ever read from git-refs.
- Judges need **Read** access to `<repo>-sessions`, or an `ENTIRE_CHECKPOINT_TOKEN`. Ask the sponsor which GitHub account their bot uses. Never make the sessions repo public.
- Authenticity uses session timestamps only, so never resume or import a session started before `FACTORY_EVENT_START`.
- Fallback for judges, which finds every checkpoint, trailer or not. Put it in the README:
  ```sh
  entire judge add https://github.com/<owner>/<repo> --dir subs --build=false
  git -C subs/<owner>_<repo> fetch https://github.com/<owner>/<repo>-sessions.git 'refs/entire/checkpoints/*:refs/entire/checkpoints/*'
  ENTIRE_REPO_ROOT=$PWD/subs/<owner>_<repo> entire brain refresh sessions
  ```
- At `/submit`: read a sample of checkpoints (`entire checkpoint list`, `entire checkpoint explain <id>`), and run the judge's real path from a fresh directory with a throwaway `HOME`. Expect the session count to match the refs in `<repo>-sessions`, and authenticity `clean_start`.

## Version pin
Entire releases often, and an older CLI that meets newer settings keys **silently captures nothing**. Everyone installs the version in `.entire/version-pin` (written by the first `enable`), and nobody upgrades mid-hack. `entire.sh preflight` fails on a mismatch. To upgrade: change the pin in a PR, then everyone reinstalls and re-runs `enable`.

## Known issues and workarounds
- The pre-push upload can make GitHub reject a branch push. The runner retries once.
- `git gc --auto` can corrupt worktree indexes. Setup sets `gc.auto 0`.
- Paths excluded only via `.git/info/exclude` get rescanned on every prompt and cause hook timeouts, so `.sandboxes/` is in `.gitignore`.
- Concurrent agents in one directory create spurious checkpoints. The factory gives each agent its own worktree.
