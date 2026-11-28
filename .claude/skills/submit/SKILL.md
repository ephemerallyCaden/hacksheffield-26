---
name: submit
description: Hour 20. Pitch script from what actually shipped, plus the submission checklist (README, Devpost text, licence, backup video, deploy quota). Use 4 hours before the deadline.
---

# Submit

Two outputs: `DEMO.md` (the pitch), and a submission that won't be rushed at 11:48. Past teams rewrote the README twice in the last hour and hit the hosting provider's deploy cap.

## Process

1. Read SPEC.md (if it exists) for the original vision.

2. Find out what actually shipped, rather than what was planned:
   - Merged PRs and their manual checks: `gh pr list --state merged --limit 100 --json number,title,body`
   - Open `needs-human` issues: features that did NOT make it
   - The main entry point and route/page structure; sponsor API integration points
   - What's deployed vs local-only, and whether `DEMO_MODE=fixtures` works for every demo step (C2)

3. Write `DEMO.md` with:

```markdown
# Demo Script — [Project Name]

## Pitch (3 minutes)

### Opening (30 seconds)
[Problem statement. One sentence. Then show the app.]

### Core demo (90 seconds)
Step 1: [Exact click/action] — [What judges see] — [What to say]
Step 2: [Exact click/action] — [What judges see] — [What to say]
Step 3: [Exact click/action] — [What judges see] — [What to say]

### Sponsor moment (30 seconds)
[The moment where the sponsor API makes it impressive. Be specific about what happens.]

### Close (30 seconds)
[Tech stack one-liner. What's next. Thank the judges.]

## Pre-demo checklist
- [ ] App running on [production URL]
- [ ] Demo data seeded / account ready
- [ ] Sponsor API key active and under usage limits
- [ ] Backup: screen recording saved to [path]
- [ ] `DEMO_MODE=fixtures` rehearsal done with Wi-Fi off
- [ ] `FACTORY_MODE=freeze` set (no merges during the demo window)
- [ ] Browser tabs pre-opened to starting state

## Known fragile points
[Things that might break during the demo and how to recover]

## Talking points if asked
- Tech stack: [what and why]
- Team split: [who built what]
- What would you build next: [one concrete feature]
```

4. Present the script. Ask for changes before writing.

## Key rules
- Only include features that ACTUALLY WORK. Read the code to verify.
- The demo path must be clicked through end to end by a human, live and with `DEMO_MODE=fixtures`, before you present the script.
- If something is broken, flag it in "Known fragile points", don't pretend it works.
- Time each section. 3 minutes total. Cut ruthlessly.

## Submission checklist (do these now, not at the deadline)
- [ ] `README.md` rewritten for judges: what it does (one line), a screenshot or GIF, how to run it, the tech stack and sponsor API, and the team. Use the `write-readme` skill if it's available.
- [ ] Licence file present (MIT unless the rules say otherwise).
- [ ] Devpost / submission text drafted from `DEMO.md`: problem, solution, how it's built, challenges, what's next.
- [ ] Repo visibility and access match the rules (`gh repo view --json visibility`).
- [ ] Backup demo video recorded with `DEMO_MODE=fixtures`, under the time limit, uploaded, and the link checked in a private window.
- [ ] Deploy quota: enough deploys left today for 2 more (check the dashboard). Production URL tested on a phone.
- [ ] `/secure` passed on the final commit.
- [ ] **Entire evidence** (`docs/entire.md` → Judging): token table (`scripts/factory/entire.sh tokens`) and the per-issue cost from `scripts/factory/status.sh` for the "measurable token efficiency" pitch slide; a work summary (`entire.sh dispatch`); a judge dry run (`entire.sh judge`); then grant the judges read access to the private `<repo>-sessions` repo. Read a sample of checkpoints before granting access: transcripts contain file contents and local paths.
- [ ] `gh variable set FACTORY_MODE --body stop` once the final build is chosen.

