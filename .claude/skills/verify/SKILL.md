---
name: verify
description: End of a feature only. Run the gate (install, build, typecheck, lint, red proof, tests, hygiene) and report PASS/FAIL. Not for use mid-implementation.
---

# Verify

Run the gate once the feature is complete (AGENTS.md W3), not after every change.

1. `scripts/factory/gate.sh` (it reads the issue number from a `agent/<N>-…` or `human/<N>-…` branch; otherwise pass `--issue <N>`).
2. Report the last line verbatim (`GATE PASS …` or `GATE FAIL <step> …`) and, on failure, the failing step's output.
3. Exit 3 (red proof) means the acceptance tests pass without the feature: they don't test the criterion. Strengthen them (T3); don't touch the implementation.
4. Exit 4 means there's no `test(#N): acceptance tests` commit. Write the tests first (W2), or label the issue `no-tests` if it truly has nothing automatable.
5. Any other failure: `/fix` with the output, then run the gate again. Three failures in a row: stop and ask a teammate.

Never report "ready" without a `GATE PASS` line for the current HEAD.
