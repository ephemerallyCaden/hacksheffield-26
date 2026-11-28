---
name: fix
description: The gate or a dev run failed. Paste the output; trace the root cause and make the smallest fix. Then one gate run.
---

# Fix

1. **Find the first real error** in the output (not the cascade). For a gate failure, the failing step is named in `GATE FAIL <step>`.
2. **Read the code at that location** and its callers. State the root cause in one sentence before you edit anything. Common hackathon causes:
   - wrong import path, typo, missing await
   - the API returned a different shape: compare with the recorded fixture, never guess (C3)
   - missing env var (compare with `.env.example`)
   - a frontend/backend contract mismatch: check `contracts/`
   - a merge from main changed something you depend on
3. **Fix the root cause** with the fewest lines. Don't refactor nearby code, and don't add error handling beyond what the cause needs.
4. **A failing test** means the code is wrong unless you can show the test contradicts its acceptance criterion (W5). Never skip, delete or loosen a test.
5. **Run the gate once** (`scripts/factory/gate.sh`). This counts toward the 3-run limit (W3).
6. Report: cause → change → gate summary line.

If the failure is in the environment (a dependency, toolchain or credential), say so and give the manual fix. Don't work around it in code.
