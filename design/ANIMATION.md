# Animation guide: the player and the Locals

One motion language for everything that moves: the player sprite on the map (#102) and every Local in AR. It's built on the 12 principles of animation, with organic push and pull: weight goes down before it goes up, and every motion overshoots and settles.

## The rig convention
A rig is a hierarchy of **rigid named parts**, each pivoting at its joint. There are no bones and no skinning: rigid parts play reliably in ViroReact, and squash and stretch come from scaling a part's node.

| Part name | What it is | Pivot |
|---|---|---|
| `body` | the main mass (the object itself) | the base centre, on the ground |
| `head` | a separate head, if the creature has one | the neck |
| `face` | the face group (already required): the mouth and any other marks | the face centre; child of `head` or `body` |
| `eyes` | the eyes alone, inside `face` (`kit.face` makes it), so a blink never moves the mouth | the eye line; child of `face` |
| `ear-l`, `ear-r` | ears, petals or any top appendage | the root |
| `arm-l`, `arm-r` | leaf arms, block arms | the shoulder |
| `forearm-l`, `forearm-r` | the lower arm, a child of `arm-*` (optional) | the elbow |
| `leg-l`, `leg-r` | boots, feet, wire loops | the hip |
| `shin-l`, `shin-r` | the lower leg, a child of `leg-*` (optional) | the knee |
| `extra-<name>` | secondary parts: halo, tail, bulbs, sprout, wings, bill | the attachment point |

A creature uses only the parts it has. A part's children follow it. Joints (`forearm-*`, `shin-*`) bend in arcs: knees flex on contact and passing, and elbows trail the shoulder swing by 1–2 frames (overlap).

## The principles, as rules
1. **Squash and stretch, preserving volume:** when y scales by s, x and z scale by 1/√s. Squash happens on contact and stretch on launch. Exaggerate it: up to 0.7 on squash, 1.3 on stretch for the pop-out; 0.95–1.05 for idles.
2. **Anticipation:** every big move starts with a smaller opposite one, e.g. a squash down before a jump, or a lean back before lunging forward. It lasts 15–25% of the move.
3. **Staging:** a clip reads in silhouette, and the face turns towards the camera at the key moment.
4. **Pose to pose:** clips are authored as key poses (anticipation, action, overshoot, settle), with easing between them.
5. **Follow-through and overlapping action:** secondary parts (`ear-*`, `extra-*`, `arm-*`) lag the body by 2–4 frames and overshoot as it stops. The hood and backpack on the player, and the halo, sprout and bulbs on Locals.
6. **Slow in and slow out:** ease every key pair. Use ease-out on launch, ease-in towards a stop, and an elastic or damped settle on landing.
7. **Arcs:** jumps and swings follow arcs, never straight lines. Rotate parts about their pivots instead of sliding them.
8. **Secondary action:** blinks (the `eyes` part's y-scale squeezes to 0.1 for 2 frames, and the mouth stays still), ear twitches, a bulb flicker on Twinkle. Small, and never upstaging the main action.
9. **Timing:** 30 fps. Snappy actions take 6–10 frames, settles 8–16 frames, idles loop over 2–3 s. Heavier creatures (Gargle, Seraphine) move slower, with less squash. Light ones (Pibbles, Bloom) move faster.
10. **Exaggeration:** push poses about 30% past real-world, as a cartoon would.
11. **Solid drawing:** squash never breaks the silhouette or intersects the ground: the feet stay planted unless the creature is jumping.
12. **Appeal:** motion shows personality. Clumsy Coney wobbles and nearly trips, shy Pibbles peeks, proud Puddles puffs its chest, and dozy Seraphine sways slowly.

**Push and pull:** the body leads and the extremities follow, then the extremities pull the body back on the settle. Bounces decay: each rebound is about 45% of the one before, over 2–3 rebounds.

## The clip library
Every Local gets these clips from a shared library, tuned per creature:

| Clip | Length | What happens |
|---|---|---|
| `idle` | loop, 2–3 s | Breathing squash and stretch (±4%), a slight sway, an occasional blink, secondary parts drifting with lag |
| `popout` | one-shot, ~1.2 s | 1. Hidden: scale 0 inside the object. 2. Anticipation: squash 0.7. 3. Burst: stretch 1.3 on an upward arc. 4. Overshoot: scale 1.1 at the peak. 5. Land: squash 0.8. 6. Two decaying bounces, then settle. Turns to the camera on the land, and secondary parts whip and settle. |
| `happy` | one-shot, ~0.8 s | Two hops, each with anticipation, stretch, airtime and a landing squash, plus overlap on the extremities |
| `react` | one-shot, ~0.4 s | A quick squash-stretch "boing" when tapped, a look towards the camera and a blink |

**Tuning per creature:** `amplitude` (0.5–1.5), `tempo` (0.7–1.3), `wobble` (clumsiness), `weight` (heavier means slower with less squash) and an optional personality override (e.g. Coney's near-trip in `idle`).

The player sprite uses the same principles for `run` (a 12-frame cycle), `idle` and `cheer` (#102).

## 2D frames: smooth, inked live

The 2D frames of every clip (the player's on the map and the Locals', from `creatures:sprites`) are rendered **smooth**: antialiased, with no nearest-neighbour pixels and **no baked ink**. The pixel look and the ink outline come from the app's live post-process (#241), which pixelates the world layer to one art-pixel grid and inks colour and alpha edges in one pass. So animate in smooth motion and let the post-process snap it to pixels; don't hand-place pixels or ink in a clip. Only the GLBs, which AR plays, keep a baked ink outline: the inverted hull.
