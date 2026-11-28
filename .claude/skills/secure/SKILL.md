---
name: secure
description: Pre-deploy security check for a public hackathon repo - leaked keys (in code and git history), keys in client bundles, exposed endpoints, debug leftovers. Run before every deploy and before making anything public.
---

# Secure

About 5 minutes. The repo is public, so assume everything committed has already been read.

1. **Gate hygiene:** `scripts/factory/gate.sh` (the hygiene step catches committed `.env*` files, key shapes, private keys and conflict markers in the branch's changes).
2. **Whole-history secrets** (the gate only checks the branch diff):
   ```sh
   command -v gitleaks >/dev/null && gitleaks detect --redact -v
   git log --all -p | grep -nE 'sk-[A-Za-z0-9]{20,}|sk_live_|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{36}|xox[bp]-|AIza[0-9A-Za-z_-]{35}|BEGIN [A-Z ]*PRIVATE KEY' | head
   ```
   A real key found anywhere in history: **rotate it at the provider first**, then remove it. Rewriting history doesn't un-leak it.
3. **Client bundle:** build, then grep the output (`dist/`, `.next/static`, `build/`) for key prefixes and for any `NEXT_PUBLIC_*`/`VITE_*` variable holding a secret (C1).
4. **Exposure (C6):** list every route and endpoint. Flag any that write data without a check, admin or debug routes, `CORS *` with credentials, servers bound to `0.0.0.0` in dev, and open storage buckets.
5. **Debris (C5):** `grep -rnE 'console\.log|debugger|print\(|breakpoint\(\)|TODO REMOVE' --exclude-dir={node_modules,.git,dist,build,.next} .`
6. **Sponsor terms:** API usage within plan limits; no personal data or likeness (voice, face) used without consent.

## Report
```
SECURITY CHECK
  Gate hygiene:       PASS / FAIL
  History secrets:    CLEAN / [n] found → rotated? 
  Client bundle:      CLEAN / [issues]
  Exposure:           CLEAN / [list]
  Debris:             CLEAN / [n]
  Sponsor terms:      OK / [issues]
  Safe to deploy:     YES / NO
```
Deploying is a human decision (C6). This skill only reports and fixes code.
