# Motion: develop, pop-out and loot reveal (#40)

How a find moves, from the Interact press to the loot, so the AR owner can build it (#12, #18). The mockups are in `design/screens/`: `ar-scan`, `ar-ready`, `find-develop`, `find-popout` (the storyboard), `find-loot` and the edge states. It follows `design/ANIMATION.md` (the `popout` clip) and the motion rules in `design/ui/DESIGN.md`.

**Units.** `f` is a frame at 30 fps (33 ms). 2D UI moves in held steps (`steps()`, 15 fps for loops) and whole art pixels (2 dp). AR offsets are in metres from the marker's anchor: `y` is up and `z` points from the anchor towards the camera. `h` is the Local's height in AR.

## 1. Interact (ar-scan → ar-ready → press)
- **Wake:** a "!" counts as centred once it has been inside the aim box (132 × 148 dp at the screen centre) for 200 ms. It stops counting after 400 ms outside, so the key doesn't flicker. On wake, the brackets snap from the aim box to the detection box in 3 held frames (100 ms) and turn `action` yellow. The ring under the object goes solid with a yellow tint. Interact swaps `interact-off` for `interact-up` with a 1-frame pop (1.06, 0.92 → 1), and the hint changes to "A Local is in view · Press Interact".
- **Ready loop:** the kit's sparkles twinkle (2 frames, 1.2 s). The glow is two stepped hard rings in `action.light` (4 dp opaque, then 4 dp at 45%), and the outer ring blinks on and off every 800 ms. No blur.
- **Press:** the face sinks in 2 frames (kit press). On the same frame the markers, rings and brackets hide, then `takeScreenshot` runs. There's no flash, shutter or sound (P2).

## 2. Develop (find-develop)
**The look:** a field-journal print (paper-light, ink rim, 4 dp shade lip, plum shadow, leather photo corners). The well holds the grabbed view framed on the object. The caption is the hex trail, "Developing…" and a tag line (`No. ??? · place · time`). The AR view runs on behind it, dimmed by 55% ink. The anchor's ring turns `magic` (dashed, tinted) with 3 `sparkle-rare` twinkles, and "Keep the cone in view" sits in the thumb zone.

**Arrive:** the print drops in from 24 dp above with a 0.8 squash, overshoots 4 dp and settles in 400 ms (`easing.overshoot`).

**The veil:** a pixel dissolve, never a fade. The well is a grid of cells (16 dp on the print, 8 dp on the 100 dp kit snapshot). Each cell gets
`v = distance(cell, object in the well) / max distance + bayer4x4(cell) / 15 × 0.42 − p`.
The cell is fog if `v > 0.5`, `magic.light` if `0.32 < v ≤ 0.5`, and clear otherwise. So the picture develops outwards from the object, in the ordered-dither pattern. A `fog.light` haze at 28% lies over the clear cells while it waits.

| Phase | Frames | `p` per held frame | Notes |
|---|---|---|---|
| Waiting loop (no answer yet) | 3 × 800 ms, loops (2.4 s, `steps(3)`) | 0.00 → 0.12 → 0.24 → wrap | Only the centre clears: the player sees what they grabbed. The trail loops at 1.2 s. |
| Resolve on `local` | 3 × 133 ms (400 ms) | Frame 1: every cell `magic.light`. Frame 2: the creature card image under cells with bayer ≥ 8. Frame 3: under cells with bayer ≥ 14. Then clear. | The well swaps from the photo to the Local on its terrain tile against its tier sky (the kit's developed snapshot). The caption becomes the name. |
| Leave | 333 ms, `easing.in` | — | The print shrinks to 25% along an arc into the Journal key, which plays `react`. The pop-out starts on the same frame. |

Build the veil as 6 pre-rendered PNG frames (3 loop, 3 resolve) at the print's size, swapped on held frames, or as a grid of `View`s. Never animate opacity.

**Other results** (see the edge-state screens):
- **`miss`:** the 3 resolve frames run backwards to full fog. The rim turns dashed, then the print drops 24 dp and goes in 2 steps. The tapped spot keeps a dashed fog ring with an empty gem and a "?" that bobs. The toast "Nothing stirs here… try something stranger." arrives (`toast-in`, 400 ms) and stays 2.5 s. The markers come back in 2 steps.
- **`developing`, or no signal:** the veil holds at full fog with the offline glyph and the caption reads "Saved". The "Still developing…" dialog docks, with the Off the Grid bonus chip from P2. On "Got it", the print flies into the "1 to develop" chip, which pops (0.6 → 1.15 → 1).
- **`duplicate`:** it resolves as for `local`, but the caption gets a "Met · time" tag. There's no pop-out and no loot, and the "You've already met this one here" dialog docks.

## 3. Pop-out (AR, find-popout)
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
- **Dust:** 2 paper-light puffs (16 × 8 dp billboards) at the feet on f20, gone in 3 held frames.
- **Tuning:** each creature's `amplitude`, `tempo` and `weight` scale this table (ANIMATION.md). Heavy Locals get less squash and a lower lift.
- **Flat fallback** (no ARCore, no camera, no surface): the same keys in 2D, with lift and forward in dp (lift 0.35 h of the sprite, forward 12 dp down). The kit's `pop` keyframes in `ui.css` have one rebound and a 1.1 × 0.7 squash; bring them in line with this table in a follow-up.

## 4. Tier glow (P2; in P1 every Local is common)
Effects grow with rarity, matching the card frames. Everything is hard-edged and stepped, with no bloom.

| Tier | Ring at the landing spot | Halo (from f14) | Sparkles | Extra |
|---|---|---|---|---|
| Common | `tier.base` lilac, dashed until f20, then solid | — | — | — |
| Uncommon | `tier.light`, solid from f5 | 2 shells | A burst of 4 at f14, gone by f24 | — |
| Rare | as uncommon | 2 shells | Burst, then 2 twinkling (2-frame loop) | — |
| Legendary | as uncommon | 2 shells | Burst, then 4 twinkling | Beam: a stepped column of `tier.light` (opaque core, 45% edge) rising 2 h from the ring over f5–f14 and collapsing at f20 |

**Halo:** two inverted-hull shells of the model, unlit, in `tier.light`: the first scaled +4% and opaque, the second +8% at 45%. In the mockups it's the same as two stepped drop-shadow rings.
**Tier plate:** at f20, the 2D plate (tier gem + "Uncommon" in `label` type on `tier.light`) drops in above the Local's head (drop-and-squash, 400 ms).

## 5. Loot reveal (find-loot)
`t = 0` is f36, the settle. A tap anywhere jumps to the end state.

| t (ms) | What | Motion |
|---|---|---|
| 0 | Place stamp ("Sheaf Sq." · grid ref · date), top left of the stage | Thunks in: scale 1.3 → 1 over 2 held frames, then a 1-frame 2 dp jolt. Never rotated. |
| 200 | Reveal dialog, docked in the thumb zone in the Local's tier frame (the HUD hides) | Drops in 24 dp with a 0.8 squash, overshoots 4 dp, settles in 400 ms |
| 600 | **Family badge** (first of a family): a gem pops off the Local and arcs into the medal slot | 400 ms arc, land squash (1.12, 0.85), ribbons follow 2 frames late. The "New" tag pops (0.6 → 1.15 → 1). |
| 1000 | **Item 1** (square slot) | Pops 0.6 → 1.15 → 1 (300 ms). The tier band fills in 2 steps and the tier pip lands last. |
| 1150 | **Item 2** | As item 1, staggered by 150 ms |
| 1500 | "Got it" and "Journal" enable; "Got it" gets the sparkles | — |

The badge reads as a medal (pointy-top gem on ribbon tails, hero 64 dp icon). Items read as things you carry (square recessed slots with a tier band). The two never share a shape.
**Got it:** the dialog leaves upwards (333 ms), the Local plays `happy`, and the markers and HUD come back. **Journal** opens the field journal with the new slot tagged "New".

## Reduced motion
Loops stop on their first frame. The develop jumps straight to its last frame, the pop-out scales 0 → 1 in 4 held frames with no bounces, and the loot appears all at once.

## Mockup-only files
`design/screens/ar-feed.svg` (a stylised camera feed) and `find-coney.png` (the Coney hero render with its background keyed out) exist only to draw the mockups. In the app, the feed is ARCore and Coney is the GLB.
