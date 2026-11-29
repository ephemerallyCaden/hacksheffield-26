# Motion: develop, pop-out and loot reveal (#40)

How a find moves, from the Interact press to the loot, so the AR owner can build it (#12, #18, #20). The mockups are in `design/screens/`: `ar-scan`, `ar-ready`, `find-develop`, `find-popout` (the full-bleed moment), `find-popout-storyboard` (its frames), `find-loot` and the edge states. The clickable prototype (`design/prototype/index.html`) plays them with these timings. Creature motion follows `design/ANIMATION.md` (the `popout` clip); the look follows `design/ui/DESIGN.md`, the darkroom print kept as a hand-drawn field notebook. Durations and eases come from `design/ui/tokens.json` → `motion`.

**Units.** `f` is a frame at 30 fps (33 ms). AR offsets are in metres from the marker's anchor: `y` is up and `z` points from the anchor towards the camera. `h` is the Local's height in AR.

**Two layers (#241).** The **world layer** (the map, the player, the Locals and their 2D frames, the loot art, AR billboards such as dust and sparkles) gets the app's live pixel-and-ink post-process. The **chrome** (sheets, prints' paper borders, pills, keys, text, the HUD) never does. Every rule below says which layer it moves.
- **Chrome** moves on one grammar: `quick` 200 ms (presses, swaps), `base` 400 ms (rise, settle), `develop` 1200 ms, all on `easing.out` = `cubic-bezier(0.2, 0.8, 0.2, 1)`; `easing.in` = `cubic-bezier(0.6, 0, 0.8, 0.2)` only for leaving. Chrome never bounces, squashes or overshoots, and it moves smoothly, not in held steps.
- **The world** plays its clips on its own held frames (the sprite sheets' fps), and only the Locals bounce.

## 0. The develop (the signature move)
Anything newly found comes up out of the paper: **latent → silver → colour**. It's a tonal ramp, never an opacity fade on its own.

| Stage | At | Colour matrix on the source image |
|---|---|---|
| latent | 0 | grayscale 1 · contrast 0.35 · brightness 1.55 · opacity 0.35 (`motion.develop.latent`) |
| silver | 60% | grayscale 1 · contrast 1.05 · brightness 1 · opacity 1 (`.silver`) |
| colour | 100% | none (`.colour`), arriving from the subject outward: a radial mask centred on the Local (or the hex) grows from 0 to 100% over the last 40% |

- **With the post-process:** the develop runs on the world layer's **source colour, before** the pixel-and-ink pass. So the ink lines that pass draws stay full strength the whole time: at latent the player sees an ink sketch on paper, the tone comes up through silver, and the colour arrives last. Never apply the develop after the post-process; it would fade the ink.
- **Where it applies:**
  - the print's image well, not its paper border, which is chrome (§2);
  - a newly entered hex on the map (§1a);
  - a new Local's slot in the journal (when it opens from the loot);
  - the level number on level-up (§6, chrome: it's a tone ramp on ink type, no colour stage).
- **The dithered edge (map only):** where a hex develops, its edge breaks into scattered board pixels. Take the revealed-hex mask, blur it (6 board px), add per-pixel noise (`0.9 × noise − 0.45`), then threshold at 0.5. Do this in board pixels, so the dither lands on the same grid as the pixel post-process. In the mockups it's an SVG filter (`design/screens/assets/map.js`); on the phone, a Skia runtime shader over the mask.
- **Build:** Skia `ColorMatrix` with a uniform `p` (0 → 1) for the ramp, plus a radial mask shader for the colour arrival. One `p`, one curve (`easing.out`).

## 1. Interact (ar-scan → ar-ready → press)
- **Wake:** a "!" counts as centred once it has been inside the aim brackets (200 × 220 dp at the screen centre, as drawn in the mockups) for 200 ms. It stops counting after 400 ms outside, so Interact doesn't flicker. On wake, in one 200 ms step:
  - the brackets turn amber;
  - the "!" bubble fills amber;
  - the spot under the object goes from a dashed paper ellipse to a solid amber one;
  - Interact goes from the dashed "No Local in view" pill to the ink pill with the amber "!" and a sparkle;
  - the hint becomes "A Local is in view · Press Interact".
- **Ready loop:** the ready "!" sends an amber ring out from its bubble (scale 0.7 → 1.5 and out, 1.6 s, repeating). Every "!" bobs 6 dp over 2.4 s. Sparkles twinkle (scale 1 → 0.6, 1.6 s). No blur, no bloom.
- **Press:** the pill scales to 0.97 (200 ms). On the same frame the markers, spots and brackets hide, then `takeScreenshot` runs. There's no flash, shutter or sound (P2).

### 1a. On the map (the walk and "Something stirs here")
- **Walking:** the player plays `run` in its walking direction (20 fps). The route behind it is a dotted ink line. The next hex shows a dashed amber outline and sits at the silver stage while the player is on the way.
- **Arrive:** the new hex develops over `developWait` (2400 ms) with the dithered edge. Its outline changes from dashed to a solid amber line, and the player plays `cheer`. The "Something stirs here" sheet rises 24 dp (400 ms) and the round primary swaps from Walk to Open AR (200 ms): an amber ring inks in and sparkles twinkle.

## 2. Develop (find-develop)
**The look:**
- **The print (chrome).** A paperBright cut-out: a 1.5 dp hand-inked border, a 12 dp white margin, and a cross-hatched band offset 8 dp down and right as its only shadow.
- **The well (a window onto the world layer).** It holds the grabbed view, framed on the object.
- **Under the print:** the caption "No. ??? · Sheaf Sq · 23:58" (words in Atkinson Next, figures in Mono), then "Developing…" with a 2 dp indeterminate line.
- **Behind the print:** the AR view runs on, dimmed by the 55% ink scrim, with the real object left clear below the print. "Keep the cone in view" sits in the thumb zone.

**Arrive:** the print settles in from 16 dp above at 1.04 scale (400 ms, `easing.out`). No squash, no overshoot.

**The develop in the well:**

| Phase | Time | What | Notes |
|---|---|---|---|
| Waiting (no answer yet) | 2400 ms, loops | `p` breathes between latent (0) and 0.6 (light silver), ease-in-out, alternating | The player sees what they grabbed coming up. The line under "Developing…" sweeps every 1.6 s. |
| Resolve on `local` | 1200 ms | The well swaps the grabbed view for the Local's card image (the Local on its tier sky) at silver; then the colour stage arrives from the Local outward | The caption becomes the name. The card image is world layer, so it gets the post-process; the develop runs before it (§0). |
| Leave | 333 ms, `easing.in` | The print shrinks to 25% along an arc into the Journal key, whose ring shows the hatched pressed state for 200 ms | The pop-out starts on the same frame. |

**Other results** (see the edge-state screens):
- **`miss`:** the develop runs back to latent (400 ms) and the print's border turns into a dashed pencil line ("not yet"). Then the print drops 24 dp and leaves (200 ms, `easing.in`). The tapped spot keeps a dashed "?" bubble that bobs. The snackbar "Nothing stirs here… try something stranger." rises (400 ms) and stays 2.5 s. The markers come back (200 ms).
- **`developing`, or no signal:** the well holds at latent with the no-signal glyph, and the caption reads "Saved" over "Develops back on the grid". The "Still developing…" sheet rises (400 ms) with the "+1 tier" Off the Grid bonus. On "Got it", the print flies along an arc into the "1 to develop" chip (333 ms), and the chip's amber dot pulses once (1 → 1.4 → 1, 400 ms).
- **`duplicate`:** it resolves as for `local`, but the caption reads "Met · time". There's no pop-out and no loot, and the "You've already met this one here" sheet rises.

## 3. Pop-out (AR, find-popout)
A full-bleed moment: the HUD, keys and sheets are gone. Only the Local, its glow and, after the settle, its name.

The Local appears at the "!" anchor, inside the object, and lands 0.10 m in front of it, facing the camera, so the real object stays visible behind it. Squash keeps volume: when `y` scales by `s`, `x` and `z` scale by `1/√s`. The values come from ANIMATION.md's `popout` clip, and each bounce is 45% of the one before.

| Key | f | ms | Pose | scale y | scale x, z | lift | forward z | Ease into it |
|---|---|---|---|---|---|---|---|---|
| hide | 0 | 0 | Hidden inside the object | 0 | 0 | 0 | 0 | — |
| **1 anticipation** | 5 | 167 | Out of hiding, squashed | 0.42 (0.6 × 0.7) | 0.72 (0.6 × 1.2) | 0 | 0 | out |
| **2 burst** | 10 | 333 | Stretched on the rising arc | 1.30 | 0.88 | 0.20 h | 0.04 | out |
| **3 overshoot** | 14 | 467 | The peak, oversized | 1.10 | 1.10 | 0.35 h | 0.07 | out, slow into the peak |
| land | 20 | 667 | Lands facing the camera | 0.80 | 1.12 | 0 | 0.10 | in |
| hop 1 | 23 / 26 | 767 / 867 | Up, then down | 1.05 / 0.90 | 0.98 / 1.05 | 0.16 h / 0 | 0.10 | out / in |
| hop 2 | 28 / 30 | 933 / 1000 | Up, then down | 1.02 / 0.95 | 0.99 / 1.03 | 0.07 h / 0 | 0.10 | out / in |
| **4 settle** | 36 | 1200 | At rest, then `idle` | 1 | 1 | 0 | 0.10 | `easing.overshoot` |

- **Turn:** the yaw turns to face the camera between f14 and f20, so the face arrives with the land (staging).
- **Follow-through:** secondary parts (`ear-*`, `extra-*`, `arm-*`) lag the body by 2–4 frames and overshoot on each land.
- **Dust:** 2 paper-light puffs (16 × 8 dp billboards) at the feet on f20, gone in 3 held frames. They're world layer, so they get the pixel-and-ink pass.
- **Tuning:** each creature's `amplitude`, `tempo` and `weight` scale this table (ANIMATION.md). Heavy Locals get less squash and a lower lift.
- **Name:** after the settle (f36), the Local's name rises 24 dp in `headline` type (400 ms, chrome). The loot follows by itself after about 1.4 s, or on a tap anywhere.
- **Flat fallback** (no ARCore, no camera, no surface): the Local's own 2D `popout` clip (36 frames, 30 fps, from `design/creatures/out/<id>-sprites.png`) plays at the object's screen position, then `idle`, as `find-popout.html` does. It keeps the same keys, because the clip is rendered from this table. It's world layer, so it gets the post-process. Logged, with no UI marker (C2).

## 4. Tier glow (P2; in P1 every Local is common)
Effects grow with rarity and belong to the world layer: the tier's colour lives with the creature, never on chrome. Everything is hard-edged, with no bloom. Colours are `tier.<name>.glow` in `tokens.json`.

| Tier | Ring at the landing spot | Halo (from f14) | Sparkles | Extra |
|---|---|---|---|---|
| Common | `glow`, dashed until f20, then solid | — | — | — |
| Uncommon | a 3 dp solid `glow` ring with a 6 dp band at 35% outside it, from f5 | 2 shells | A burst of 4 kit sparkles (paper) at f14, gone by f24 | — |
| Rare | as uncommon | 2 shells | Burst, then 2 twinkling | — |
| Legendary | as uncommon | 2 shells | Burst, then 4 twinkling | Beam: a column of `glow` (opaque core, 45% edge) rising 2 h from the ring over f5–f14 and collapsing at f20 |

**Halo:** two inverted-hull shells of the model, unlit, in `glow`: the first scaled +4% and opaque, the second +8% at 45%.
**Tier name:** the floating tier plate is gone; chrome stays out of the moment. The tier reads in the loot reveal as its name plus drawn triangles (§5).

## 5. Loot reveal (find-loot)
A full-bleed moment over the AR view: an ink gradient rises from the bottom, and the Local stays on its glow ring, playing `idle`. `t = 0` is f36, the settle. A tap anywhere jumps to the end state.

| t (ms) | What | Motion (chrome unless noted) |
|---|---|---|
| 0 | Place line, top left: the hex glyph, "Sheaf Sq", then "S1 · 29.11.26 · 23:59" in Mono | Rises 12 dp, 400 ms. Never rotated. |
| 200 | The tier (name + triangles), the name in `display` type, then "No. 001 · Street furniture · Engineer" | Rise 24 dp, 400 ms, staggered by 60 ms |
| 600 | **Family badge** (first of a family): its token ring inks in and the badge art (world layer) develops in it | Ring 200 ms; the art develops over 400 ms (latent → colour, no silver hold); the "New" tag arrives 200 ms later |
| 1000 | **Item 1** | As the badge, without the tag |
| 1150 | **Item 2** | As item 1, staggered by 150 ms |
| 1500 | "Journal" and "Got it" are in place | Rise 12 dp, 400 ms. Both work from t = 0, since a tap jumps to the end. |

The badge and the items share the round 72 dp token. The badge art (a medal) and its "Family badge" label tell them apart.
- **Got it:** the content sinks 24 dp and leaves (200 ms, `easing.in`), the Local plays `happy`, and the markers and HUD come back (200 ms).
- **Journal:** opens the field journal, where the new Local's slot develops in (1200 ms) beside a "New" tag.

## 6. Level-up (progress-levelup)
A full-bleed moment on graph paper.
- The player plays `cheer` (15 fps); world layer.
- Kit sparkles twinkle around it.
- The level number develops (tone ramp on ink type, 1200 ms, 300 ms delay).
- The XP gain fills in amber (400 ms).
- The new title rises (400 ms).
- "Continue" carries two sparkles.

## Reduced motion
Follow the system setting (Android "Remove animations").
- **Loops** stop on their first frame: no bob, ring ping, twinkle, breathing print or sweep line.
- **The waiting print** holds at its half-developed still (`p` = 0.6), so the player still sees what they grabbed.
- **One-shots** jump to their end state: the develop, the hex reveal and the journal slot all appear in colour.
- **Sheets** and the loot appear in place.
- **The pop-out** shows the Local at rest (`idle`, frame 0), at most with a 200 ms scale from 0.9 to 1, with no bounces. The §3 keys aren't altered, just skipped.

## Flags for the AR owner (#20)
The creature motion in §3 is unchanged. Four spots where the new look touches it:
1. **`easing.overshoot`** (the settle row in §3) is no longer in `tokens.json`, which keeps only the chrome's `out` and `in`. It's the creature's own ease from ANIMATION.md, so it stays; take it from there.
2. **The tier plate** that dropped in above the Local's head at f20 is gone, because chrome stays out of the pop-out. The tier now shows in the loot reveal.
3. **The aim box** is now the drawn brackets, 200 × 220 dp (it was 132 × 148). Check it against the detector's central field of view.
4. **The flat fallback** used the old kit's `pop` keyframes. It now plays the Local's own `popout` sprite clip.

## Mockup-only files
`design/screens/ar-feed.svg` (a stylised camera feed) exists only to draw the mockups. In the app, the feed is ARCore and the Locals are the GLBs (2D sprite frames for the flat fallback and the journal).
