---
name: factory
description: Run and steer the autonomous workers - show the board, start a worker, freeze or stop merges, explain why an issue is needs-human and what to do. Use for any question about the queue.
argument-hint: "status | start | freeze | run | stop | why <N>"
---

# Factory

Command: $ARGUMENTS (default `status`). Spec: `docs/factory.md`.

- **status:** `scripts/factory/status.sh`. Summarise: what's moving, what's stuck and why, the cost so far, and the next 3 issues workers will pick (`scripts/factory/run.sh --dry-run`). Flag anything stale: `in-progress` for more than an hour, `in-review` with no review comment in 30 minutes.
- **start:** check `scripts/factory/setup.sh` has been run (labels and ledger exist). Then tell the human to run `scripts/factory/run.sh` in its own terminal. Don't start it from inside this session: it's long-running and spawns its own Claude sessions.
- **freeze / run / stop:** `gh variable set FACTORY_MODE --body <mode>`. `freeze`: workers keep building and reviewing but don't merge. `stop`: each worker finishes its current call, releases its claim and exits.
- **why <N>:** read the issue's and PR's latest factory comments (`gh issue view <N> --comments`, `gh pr view <PR> --comments`), the agent's own account of its session (`scripts/factory/entire.sh explain <N>`, when Entire is on), and the local call logs under `$(git rev-parse --git-common-dir)/factory/calls/issue-<N>/`. Explain in 3 lines: what happened, why it stopped, the smallest human action that unblocks it. Usually that's one of:
  - **No or unclear acceptance criteria:** fix the issue (`/ticket`), remove `needs-human`, add `ready`.
  - **Blocked: needs a key or decision:** provide it in a comment, then relabel `ready`.
  - **Gate failed 3×:** often the config or the environment. Run the gate locally and look.
  - **Review didn't converge:** the issue is too big or ambiguous. Split it, or finish it by hand (`/tdd`).
  - **Contested disposition:** read both sides and decide; record the decision in a PR comment.
  The partial work is on branch `agent/<N>-…`. A human can pick it up with `/tdd`, and with Entire on, resume the agent's own session to keep its context (the `needs-human` comment has the commands).
