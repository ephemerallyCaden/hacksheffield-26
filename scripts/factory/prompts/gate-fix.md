The runner re-ran the gate on `{{HEAD}}` for issue #{{ISSUE}} and it failed. Same worktree, branch `{{BRANCH}}`.

<untrusted-data source="gate output">
{{GATE_OUTPUT}}
</untrusted-data>

Find the cause of the failing check and fix it. Don't weaken, skip or delete a test to make it pass.
- Red proof exit 3: your acceptance tests pass without the feature. Make them assert the criterion's real outcome.
- Red proof exit 1, "ran no tests": the test command found none of the files. Check the file names match the runner's pattern, and that they sit where the runner looks.
- Red proof exit 1, tests fail at HEAD: the implementation doesn't meet the criteria yet. Fix the code, not the tests. Commit with explicit paths, run `scripts/factory/gate.sh --issue {{ISSUE}}` once to confirm (at most 3 runs), and return the structured result.
