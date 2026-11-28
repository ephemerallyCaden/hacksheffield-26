`{{BASE}}` moved while issue #{{ISSUE}} was in review. The runner merged `origin/{{BASE}}` into `{{BRANCH}}` and git reported conflicts in:

{{CONFLICT_FILES}}

Resolve every conflict marker so that **both** changes keep working: the work already on `{{BASE}}` and this issue's feature. Read the commits that landed on `{{BASE}}` (`git log {{MERGE_BASE}}..origin/{{BASE}}`) to understand their intent. Don't drop either side's behaviour to make it compile. Stage the resolved files by explicit path and run `git commit --no-edit` to finish the merge. Then run `scripts/factory/gate.sh --issue {{ISSUE}}` once (at most 3 runs) and return the structured result. If the two changes truly contradict each other, return `status: blocked` and explain the contradiction.
