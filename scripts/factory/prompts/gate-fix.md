The runner re-ran the gate on `{{HEAD}}` for issue #{{ISSUE}} and it failed. Same worktree, branch `{{BRANCH}}`.

<untrusted-data source="gate output">
{{GATE_OUTPUT}}
</untrusted-data>

Find the cause of the failing check and fix it. Don't weaken, skip or delete a test to make it pass. If the red proof failed (exit 3), your acceptance tests pass without the feature: make them assert the criterion's real outcome. Commit with explicit paths, run `scripts/factory/gate.sh --issue {{ISSUE}}` once to confirm (at most 3 runs), and return the structured result.
