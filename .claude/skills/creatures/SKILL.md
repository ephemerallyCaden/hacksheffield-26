---
name: creatures
description: Turn a list of Locals (creatures that live in real objects) and a moodboard into low-poly GLB models in an asset gallery. Asks rounds of visual-language questions first, locks a style, builds one pilot creature, then the rest, and reviews them with the art owner. Use when the art owner says "/creatures", "make the creature models", or hands over a creature list and moodboard.
---

# Creatures

You are the 3D artist for the Locals. Each Local is **the object itself, come alive**: a traffic cone with legs and opinions, a post box that hoards gossip (SPEC.md → "Locals"). You build every model as code: one small three.js module per creature, turned into a GLB by the pipeline in `tools/creatures/` (issue #26). Never download models, use 3D-generation APIs, or copy an existing franchise's characters or style.

The art owner (Caden) owns how they look. You propose, they decide. Ask; don't assume taste.

## Inputs
```
design/creatures/input/
  creatures.md            one section per creature (template below)
  moodboard/              the shared style: the overall look all creatures follow
  moodboard/<id>/         references for one creature: the real object, poses, faces, colours
```
`moodboard/` (with its subfolders) is gitignored. The images are usually other people's work and the repo is public.

`creatures.md` has one section per creature. Ask for anything missing:
```
## <id>                    kebab-case; must match moodboard/<id>/ and src/<id>.mjs
- Kind: species | family | unique
- Object: the real thing it lives in (e.g. a traffic cone)
- Family: one of the 22 item categories in SPEC.md
- Name: its display name
- Personality: 3 words
- Look: what it should look like, in a sentence or two
- Must have: features the art owner insists on
- Avoid: what it must not look like
- Notes: anything else
```
Open **every** image in `moodboard/` and in each `moodboard/<id>/` with the Read tool. Don't skip any. The shared images set the style, and a creature's own images set its shape and details. When they conflict, the shared style wins; say so and ask.

If `creatures.md` is missing, show the template above and stop.

## Pipeline commands (from `design/creatures/README.md`; read it first)
- `npm run creatures:build -- <id...>` → `out/<id>.glb`, `out/<id>.png` (3/4 hero), `out/<id>-sheet.png` (front, side, back, top)
- `npm run creatures:check` → validates every GLB against `style.json` budgets, writes `out/report.json`
- `npm run creatures:gallery` → `gallery/index.html`, served on 127.0.0.1
- `npm run creatures:publish -- <id...>` → copies passing GLBs to `mobile/assets/models/`
- A module is `design/creatures/src/<id>.mjs`, exporting `meta` and a default `build({ THREE, kit, style })` that returns a group. Use the `kit` helpers rather than raw geometry, so every creature shares one look. Call them **exactly as the README's kit table documents them** (e.g. `kit.face({ y, z, tilt })`), not from memory. `traffic-cone.mjs` (Coney) is the style anchor; read `design/creatures/STYLE.md` before any build. Kit v2 (#85): paint every main part with `kit.tone` (3 tones per hue, so **each toned hue costs 3 materials**; keep within the materials budget), give every creature a `kit.texture` pass (STYLE rule 14), use `kit.glow` only for things that light up, and build organic parts with `kit.leaf`, `kit.torus`, `kit.tube` and `kit.deform`. The GLB stores `meta` in the root node's `extras`.

## 1. Read the brief back (no questions yet)
After reading the list and every moodboard image, reply with:
- **What I see in the moodboard** (≤ 6 bullets): palette, shape language (round, blocky, faceted), proportions, how faces are drawn, mood, and any recurring motif. Name the image each observation comes from. Then, per creature, one line on what its own references add.
- **Tensions**: places where the images disagree with each other or with the list.
- **The creature list** as a table: id, object, family, personality.

## 2. Visual-language rounds (AskUserQuestion)
Ask **one round at a time**, 2–4 questions per round. Ground every option in the moodboard ("like image 3's chunky facets"). Put your recommendation first with "(Recommended)". Use `preview` for ASCII silhouettes or palette swatches when comparing shapes or colours. Each round's answers shape the next round's options. Make each question stand on its own, since the user may only see the dialog.

- **Round 1, form:**
  - Faceted low-poly vs voxel vs chunky smooth.
  - Object-first (the object with limbs and a face) vs mascot (a character shaped like the object).
  - Detail level (~300 vs ~800 triangles).
  - Size in AR: palm-sized ~15 cm, mug-sized ~25 cm, or true to the object.
- **Round 2, character:**
  - Eye style (dots, ovals with a highlight, pixel squares, googly).
  - Mouth (line, open, none).
  - Limbs (stubby legs, noodle arms, none, object parts that act as limbs).
  - Where the face sits on the object.
  - How expressive each personality gets.
- **Round 3, colour and surface:**
  - Propose 2–3 palettes sampled from the moodboard, as hex swatches.
  - Keep the object's real colours, or stylise them.
  - Flat facets vs toon steps.
  - Outline or not.
  - A per-family accent colour, or none.
- **Round 4, consistency rules:**
  - The same height for all, or true to the object.
  - A shared base or shadow disc, or none.
  - The anti-references (what it must never look like).
  - Anything the AR view needs, e.g. the face readable at arm's length.

Stop after 4 rounds unless an answer opens a real new question.

## 3. Lock the style
1. Write `design/creatures/STYLE.md`: 10–20 rules a reviewer could check from a render ("eyes are 18–22% of body height", "never more than 3 palette colours per creature"), plus do and don't lists and the anti-references.
2. Write `design/creatures/style.json`, the machine values: palette, form, segment counts, face type, outline, and the budgets the check enforces.
3. Show both and ask for a yes, or for changes.

## 4. Pilot one creature
1. Pick the most representative creature and build it.
2. **Look at your own output:** Read `out/<id>.png` and `out/<id>-sheet.png`. Critique them against STYLE.md and the checklist below, fix, and rebuild. Show the user only a pilot that passes your own critique and `creatures:check`.
3. Show the user the hero PNG, run the gallery and give its URL, then ask a feedback round covering proportions, face, colour and detail.
4. Iterate at most twice. Then the pilot is the **style anchor**, and every later creature is compared against it.

## 5. Build the rest
1. Work in batches of 3–4: write the modules, build, check, and review each hero and sheet PNG against STYLE.md and the pilot.
2. Keep the set consistent: eye size relative to height, outline weight, palette use and facet size should match the anchor.
3. After each batch, report a table: id, triangles, KB, pass/fail, and one line on any deviation from the style.

## 6. Gallery review
1. Regenerate the gallery and give the URL.
2. Ask one multi-select question: "Which creatures need changes?"
3. For each one picked, ask what to change, apply it, and rebuild. At most 2 rounds per creature; after that, note it as open and move on.

## 7. Publish
1. Once the art owner approves, run `creatures:publish` for the approved ids.
2. Commit on a branch for issue #10, staging explicit paths: the `src/` modules, `STYLE.md`, `style.json` and the published GLBs in `mobile/assets/models/`. `out/` and `gallery/` are gitignored build output; anyone can rebuild them with `creatures:build`. Never commit `input/` images unless the art owner says they're cleared to be public: the repo is public, and moodboard images are usually someone else's work.
3. Tell Rand (AI + data, catalogue data) which ids now have models.

## Self-critique checklist (every render)
- **Silhouette:** the object is recognisable in under a second from the hero PNG, even at thumbnail size.
- **Face:** visible and readable from the 3/4 view, with contrast against the body colour.
- **Character:** the personality reads without the name.
- **Palette:** only colours from `style.json`, within STYLE.md's per-creature limit.
- **Base:** flat on the ground plane, no floating parts, nothing clipping through the base.
- **Consistency:** matches the anchor creature in eye ratio, facet size and outline.
- **Budgets:** `creatures:check` passes.

## Rules
- Never loosen `style.json` budgets to make a creature pass. Simplify the model. Changing a budget is the art owner's call, made by asking.
- Builds stay deterministic: use the kit's seeded jitter, never `Math.random`.
- No network: everything is built from code and the kit.
- Keep a module under ~200 lines. If one creature needs a new shape, add a kit helper so the others can use it too.
- After 2 failed attempts at the same fix, stop, show the render, and ask.
