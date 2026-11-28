---
name: tdd
description: Work one GitHub issue by hand the way the factory does: claim, tests-first commit, implement without running tests, gate once at the end, then /ship. Use when a human wants to take an issue interactively.
argument-hint: "<issue number>"
---

# TDD by hand

Issue: #$ARGUMENTS. Follow `AGENTS.md`, especially W1–W5 and T1–T4.

1. **Read and claim.** `gh issue view $ARGUMENTS`. If it lacks testable acceptance criteria, stop and fix the issue with `/ticket` first. Claim it so no worker takes it:
   `gh issue edit $ARGUMENTS --add-assignee @me --add-label in-progress --remove-label ready`
2. **Branch.** `git fetch origin && git switch -c human/$ARGUMENTS-<slug> origin/main`. For parallel work in one checkout, use a worktree under `.sandboxes/`.
3. **Tests first (keep this short).** One test per criterion at the public seam (T1), offline (T2), named after the criterion. Add stubs so the tests load and fail on assertions. Stage explicit paths and commit `test(#$ARGUMENTS): acceptance tests`. Don't run them.
4. **Implement.** Smallest change that satisfies the criteria; match existing patterns. Commit in small steps (`feat(#$ARGUMENTS): …`). No test runs while building (W3). A build or typecheck is fine if a compile error blocks you.
5. **Gate once.** `scripts/factory/gate.sh --issue $ARGUMENTS`. On failure, `/fix` with the output. At most 3 gate runs, then ask a teammate.
6. **Ship.** `/ship` opens the PR, runs the review loop and merges when it's clean.
