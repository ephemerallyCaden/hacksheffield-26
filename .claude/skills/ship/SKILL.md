---
name: ship
description: Finish an issue by hand - gate, push, PR with Closes #N, review loop, merge when clean. Use when a hand-worked feature is complete.
---

# Ship

1. **Gate.** `scripts/factory/gate.sh` must end `GATE PASS` on HEAD (`/verify`).
2. **Update from main.** `git fetch origin && git merge --no-edit origin/main`. If that brought in changes, run the gate again. Resolve conflicts so both sides keep working; never drop the other side's behaviour.
3. **Push your branch** (never main): `git push -u origin HEAD`.
4. **PR.** `gh pr create --base main --title "feat(#N): <outcome>" --body-file <tmp>`. The body has `Closes #N`, a criteria → test table, manual checks, the gate summary line, and the reason for any new dependency. Then `gh issue edit N --remove-label in-progress --add-label in-review`.
5. **Review loop.** `/review <PR>` until it's clean (at most 2 fix rounds).
6. **Merge.** Check `gh variable get FACTORY_MODE`: if it's `freeze`, leave the PR for the merge owner. Otherwise:
   `gh pr merge <PR> --squash --match-head-commit $(git rev-parse HEAD)`, then delete the remote branch through the API:
   `gh api -X DELETE "repos/{owner}/{repo}/git/refs/heads/$(git branch --show-current)"`. No `--delete-branch`: gh runs local git for it, which broke the factory's merge (#90). If the delete fails, say so in the report; the merge still stands.
7. Report: `Shipped #N: <title> (PR <url>), review rounds: <r>, gate: <summary line>`.

Stage explicit paths at every step. Never `git add -A`, never push main, never `--force`.
