Now implement issue #{{ISSUE}} so the acceptance tests you just committed pass. Same worktree, same branch `{{BRANCH}}`.

- Build exactly what the issue and its tests ask for. Its "Out of scope" section is binding. Problems you notice outside the issue go in `follow_ups`, not into code.
- Follow `AGENTS.md`. Match the existing patterns; no new frameworks. A new dependency needs a one-line reason in `assumptions`.
- Don't edit the tests-first files unless a test is genuinely wrong. If you do, list the file and the reason in `tests_changed`; the reviewer will check it.
- **Don't run tests while you work.** You can't run test commands directly. You may run the build, typecheck or lint if a compile error is blocking you.
- Commit in small steps, `feat(#{{ISSUE}}): <what>` or `fix(#{{ISSUE}}): <what>`, staging explicit paths. Never `git add -A` or `git add .`. Leave no scratch files behind.
- **When the implementation is complete**, run `scripts/factory/gate.sh --issue {{ISSUE}}` once. If it fails, read which check failed, fix it, commit, and run the gate again. At most 3 gate runs in total. If the third fails, stop and return `status: blocked` with the gate's last summary line in `blocked_reason`.
- If something only a human can resolve blocks you (a missing API key, contradictory criteria, a dependency issue that isn't done), stop early and return `status: blocked` with exactly what is needed.

Return the structured result. `summary` is for the PR description: what changed, from the user's point of view. `manual_checks` are the clicks a human should make on the demo path to see it working.
