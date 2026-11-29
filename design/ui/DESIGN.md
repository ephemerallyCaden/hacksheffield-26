# UI design system v1: the field journal

The app's interface is the explorer's **field journal**, laid over the map: parchment pages on hex graph paper, plum ink, chunky pixel chrome painted in the same hue-shifted 3-tone ramps as the Locals. It shares the map's ink (`#2a1f3d`), its dashed hex borders and its 2:1 hex tile, so the map, the creatures and the UI read as one world.

- **Tokens:** `tokens.json` (import it from `mobile/` `theme.ts`).
- **Working kit:** `kit/ui.css` and `kit/components.html`; screenshot in `components.png` (412 dp wide at 2.625×).
- **Pixel art:** `kit/assets/`, built by `node design/ui/tools/make-assets.mjs` from the creature renders and the palettes. Re-run it after the creatures change.
- **Screenshot:** `node design/ui/tools/shoot.mjs design/ui/kit/components.html design/ui/components.png`.
- **Fonts and licences:** `fonts/`, `ATTRIBUTION.md`.

## Principles
1. **One world, one ink.** Every outline is `ink` `#2a1f3d`, the creatures' and the map's ink. Nothing is grey or black: neutrals are parchment and plum (AGENTS.md P3).
2. **Two hexes carry meaning.**
   - The **tile** (flat-top, twice as wide as tall, 45° stepped sides) is the map's H3 hex in 3/4 view. It means **a place**: journal slots, place stamps, the loader, the Interact button and the HUD's AR key.
   - The **gem** (pointy-top, 2:1 stepped slopes) is the iso block seen front-on. It means **a thing you found**: tier pips, the level badge, family badges and the "!" marker.
3. **Dashed means not yet; solid means met.** Fog tiles, silhouettes, empty slots, disabled buttons and the loader's empty hexes all use the map's dashed border (6 dp on, 4 dp off). Anything present or earned has a solid rim.
4. **Painted, not shaded.** Every surface is 3 tones: a warm light along the top or top-left edge, the base, a hue-shifted shade lip at the bottom. Shadows are hard, offset, and plum (`#4b3f6c`), never a blur.
5. **Yellow is you, now.** `action` yellow is the map's player-hex glow. It's used only for the player's level, the current action (Open AR, Interact) and the "!". One yellow thing per screen is the thing to press.
6. **The thumb does the work.** Every primary action is in the bottom 272 dp; the top of the screen only shows status.
7. **Big shapes, no noise.** Pixel features are at least one art pixel (2 dp) and textures are a few large patches, as P3 asks for the creatures.

## The pixel unit
One **art pixel** is **2 dp** (`tokens.pixel.unit`). Every rim, bevel, notch, shadow offset, icon pixel and sprite pixel is a whole number of art pixels.

- PNGs in `kit/assets/` are drawn at 1 image pixel per art pixel and shown at exactly 2×, with nearest-neighbour sampling (`image-rendering: pixelated`).
- **On the phone:** draw one art pixel as `round(2 × PixelRatio.get())` device pixels (5 on the 2.625 demo phone) so art never resamples. Pre-scale the PNGs with nearest-neighbour to that integer and set the image size in dp to `devicePx / PixelRatio`. React Native's `Image` on Android filters bilinearly when it scales, so never let it scale pixel art.

## Colour
All values come from `design/creatures/style.json` or the map palette v2; `tokens.json` → `color` has them all.

| Token | Light / base / shade | Use |
|---|---|---|
| `ink` | `#2a1f3d` (soft `#4b3f6c`, faint `#6a5a8a`) | Rims, text, the "!" glyph. `inkSoft` for secondary text, `inkFaint` for disabled text only. |
| `paper` | `#fbf1d8` / `#f1dfbc` / `#d6a995` | Panels, buttons, the HUD, page background. |
| `fog` | `#f6eed8` / `#e5dac1` / `#d1b49f` | Not yet: disabled faces, unmet slots, silhouettes (`fog.shade`), the XP track. |
| `leather` | `#c86c4e` / `#af4442` / `#84314e` | The journal's binding: title banners, dialog tabs, section numbers, badge ribbons. |
| `action` | `#fff59c` / `#ffd339` / `#f09b48` | You, now: primary buttons, Interact, the "!", the level gem. |
| `go` | `#b8ec6a` / `#3fbf5a` / `#1c8a7a` | XP and "Develop now". |
| `magic` | `#d6a6ff` / `#8a6cff` / `#4a3fbf` | Developing, "something stirs", the develop queue. |
| `offline` | `#4abdb1` / `#07a7a7` / `#16819d` | Off the Grid: offline-ready, no-signal finds. |
| `alert` | `#ff9a5c` / `#f2392b` / `#b8225a` | Pins and the no-signal cross only. There are no red error screens (C2: gentle misses). |
| `stamp` | `#a8344a` | Place stamps. Undocumented places stamp in `magic.shade`. |
| `shadow.map` | `#4b3f6c` | Every drop shadow and lip on paper and over the map. |

**Tiers** (`tokens.tier`), from SPEC.md:

| Tier | Light / base / shade | Effects (they grow with rarity) |
|---|---|---|
| Common (white/grey) | `#ffffff` / `#d8c8e0` / `#7a6a8a` | A lilac-silver frame. Its "grey" is hue-shifted lilac. |
| Uncommon (blue) | `#b8f5e8` / `#3fb6f2` / `#3a5fd1` | + corner rivets |
| Rare (purple) | `#d6a6ff` / `#8a6cff` / `#4a3fbf` | + 4 corner gems, 2 sparkles |
| Legendary (orange/yellow) | `#fff07a` / `#ffc21a` / `#f07c1a`, accent `#ff6a1a` | + yellow corner gems, 4 sparkles, a stepped 2-ring halo, a shimmer sweep |

**Roles** (`tokens.role`) colour family badges and the role square on cards: Architect terracotta, Artist pink, Naturalist green, Engineer navy, Wanderer teal.

**Terrain** (`tokens.terrain`) is the map's ramps, used for journal tiles: a Local stands on a tile of the terrain where you met it.

**Contrast:** body text is `ink` or `inkSoft` on paper (≥ 7:1). Text on coloured chips is `ink`, never paper-white (the teal and purple fail AA for small paper text). `inkFaint` is only for disabled labels.

## Type
Two OFL pixel fonts from the Google Fonts repository (see `ATTRIBUTION.md`):

- **Jersey 10** (`font.display`) for every word: chunky, warm and readable at body size. One font pixel is 75/1400 em, so 56 dp draws 3 dp font pixels and 38 dp about 2.
- **Silkscreen** (`font.label`) for capitals and numbers: tags, captions, counts, stamps. One font pixel is 1/8 em; use only 12, 16 or 24 dp. Always uppercase, letter-spacing 1.

| Style | Font | Size / line | Use |
|---|---|---|---|
| `display` | Jersey 10 | 56 / 52 | Level-up, big moments |
| `title` | Jersey 10 | 38 / 38 | Dialog titles, Interact, the level number |
| `heading` | Jersey 10 | 28 / 30 | Card names, toasts, buttons (`button`, letter-spacing 1) |
| `bodyLg` | Jersey 10 | 24 / 31 | Banners, gentle misses |
| `body` | Jersey 10 | 19 / 25 | Lore lines, dialog copy |
| `label` | Silkscreen | 16 / 18 | Tabs, section labels |
| `tag` | Silkscreen | 12 / 14 | Tier tags, numbers, captions, HUD labels |

Rules: sentence case for Jersey and uppercase for Silkscreen. Body styles keep a line height of at least 1.3× (lore and dialog copy run to 3 lines); single-line headings may sit tighter. Never set Jersey below 19 dp or Silkscreen below 12 dp. Text on a coloured face gets a 2 dp hard text shadow one tone lighter (on yellow) or darker (on leather), never a blur. Floating numbers (`+40 XP`) use the 8-direction ink outline (`--ink-text`).

## Spacing, radii, outline, shadow
- **Spacing:** a 4 dp scale (`tokens.space`: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64). Screen margin 16, gutter 12, panel padding 16 (20 top under a tab).
- **Radii:** none. Corners are **notched**: the ink rim stops one art pixel short of each corner, the classic pixel rounded box (`radius.notch` = 2). Hex shapes replace rounding everywhere else.
- **Outline:** exactly one **2 dp ink rim** around every surface, button, slot, sprite and icon. Solid for present, dashed 6/4 for not yet. Inner rules (a dialog's stitched edge, the HUD's top seam) are dashed in `paper.shade`. In CSS the rim is four hard box-shadows (`--rim`), or four drop-shadows for PNGs (`--rim-f`).
- **Bevel:** a 2 dp light band inside the top (and left) edge and a 4 dp shade lip inside the bottom.
- **Shadow:** a hard `shadow.map` offset of 6 dp below the rim (4 dp visible) for raised things; 2 dp for pressed things; none for disabled things. The legendary halo is the only glow: two stepped hard rings in `tier.light` (opaque, then 45%).

## Iconography
- 16 × 16 art-pixel canvas (32 dp on screen), a glyph of at most 12 × 12 inside, and a 2 dp ink rim that the build adds around the glyph's silhouette.
- 3-tone, lit from the top left, using one ramp plus at most one accent ramp. White-light shine pixels in 2 × 2 or larger blocks only.
- Set: map (a tile with a pin), journal, binoculars (AR), walk (boot), star (XP), develop (sparkles), pin (place), offline (bars with a cross), satchel, back, close, and family glyphs (lamp, flower, question).
- Icons sit centred in a 56 dp key or a 40 dp coloured cell. Never scale an icon to anything but 32 dp (or 64 dp for a hero).
- No camera, shutter or photo icon anywhere (P2): the find is "Interact", and its glyph is the "!" gem.

## Motion
The UI follows `design/ANIMATION.md`: anticipation, squash and stretch, overshoot, decaying bounces (each about 45% of the last). UI-specific rules:

1. **Held frames.** Pixel UI moves in steps (`steps()` at 15 fps for loops) so art stays on the pixel grid. Only translations of whole art pixels.
2. **Press:** the face drops 4 dp in 2 frames (66 ms) and its lip and shadow shrink by the same amount, so the bottom edge stays put. Release springs back with a 1-frame overshoot.
3. **Arrive:** toasts and dialogs drop in from 24 dp above with a vertical squash to 0.8, overshoot by 4 dp, and settle (400 ms, `easing.overshoot`).
4. **Gain:** `+40 XP` pops from 0.6 to 1.15 and settles (900 ms) while the XP bar fills in 12 steps. Level-up uses `display` type and the gem's pop.
5. **Idle life:** the "!" bobs 8 dp over 1.6 s with a stretch at the top (1.05) and a squash on the way down; sparkles twinkle on 2 frames. Idle loops stay small, never upstaging the creature.
6. **Pop-out (flat fallback):** the `pop` keyframes: scale 0, squash 0.7, stretch 1.3 on the rise, overshoot 1.1 at the peak, land at 0.82, one small rebound, settle (1.2 s). These are the `popout` clip values from ANIMATION.md.
7. **Develop:** a snapshot develops from fog through a checker of 8 dp `magic.light` squares (2.4 s, 3 steps). It never fades smoothly: it develops like a pixel dissolve.
8. Respect reduced motion: loops stop and one-shots jump to their end state.

## Layout: 412 × 915 dp, one-handed
- **Grid:** 4 columns of 86 dp, 12 dp gutters, 16 dp margins. Status bar 24 dp, gesture bar 24 dp.
- **Zones** (`tokens.layout.zones`):
  - **Info, 0–120:** the profile header (level gem, title banner, XP bar) on paper with a plum shadow. Read-only.
  - **Stage, 120–643:** the map or the AR view. Status chips float at its top right. Nothing to press here except the "!" itself and map hexes.
  - **Thumb, 643–915:** the HUD and everything you press: the "Something stirs here" prompt, dialog buttons, Interact. Dialogs dock just above the HUD, never centred high on the screen.
- **HUD:** 84 dp plus the 24 dp gesture inset. Journal key on the left, the raised AR tile key in the centre (it rises 40 dp above the bar), Walk ("Simulate walk") on the right. In AR mode the centre key becomes Interact, the left key goes back to the map, and the right key opens the journal.
- Touch targets are at least 48 dp; keys are 56 dp.

## Components
Every component below is in `kit/components.html`. Sizes are dp.

### Pixel frame (the base of everything)
A face colour, a notched 2 dp ink rim, a 2 dp light band at the top and a 4 dp shade lip at the bottom, and a 6 dp plum drop shadow. **In React Native** box-shadow stacks aren't available: build it as nested `View`s (an ink `View` with 2 dp margins on its top and bottom rim strips, so the corners stay open) or as a 9-slice made from 3 × 3 `View`s. Don't use `borderRadius`.

### Buttons
| Variant | Face | Use |
|---|---|---|
| Primary | `action` | The one thing to do: Open AR, Got it |
| Secondary | `paper` | Not now, Back |
| Go | `go` | Develop now |
| Icon key | `paper`, 56 × 56, 32 dp icon | HUD keys, back, close |

- Height 56, min width 120, padding 0 20, label `button` (Jersey 28). An icon left of the label is 32 dp with an 8 dp gap.
- **Normal:** light band, shade lip, 6 dp plum shadow.
- **Pressed:** moves down 4 dp; the lip turns into a 4 dp shade band at the top (pressed in); the shadow drops to 2 dp.
- **Disabled:** sits pressed-in on `fog` with an `inkFaint` label, a **dashed** rim and no shadow. A disabled icon key fades its icon to 45%.

### The tile button (Interact, the HUD's AR key)
A tile-shaped key drawn as pixel art: `interact-up.png`, `-down.png` and `-off.png` (212 × 120), `tile-btn-*.png` (132 × 76).
- **Enabled** (a "!" is in view): `action` face with a light band along its upper edges, one big warm shine patch, a 4 art-pixel shade lip, a plum shadow, and sparkles twinkling around it. Label "Interact" in Jersey 38 with the small "!" gem.
- **Pressed:** the face sinks 3 art pixels and loses the lip. This is when the app hides the markers and grabs the AR view (P2): no shutter sound, no flash, no camera screen.
- **Disabled** (no "!" in view): flat fog tile, dashed rim, label "No Local in view" in `inkFaint`. It stays in place so the thumb doesn't move.

### Dialog (panel)
Paper, ink rim, bevel, plum shadow, and a dashed `paper.shade` stitch 6 dp inside the edge. A leather **tab** overlaps the top-left edge with a 32 dp icon and a `label`-style title. Body: `title` or `heading`, then `body` in `inkSoft`. Actions: a row of two buttons, secondary left and primary right, each `flex: 1`. Docks above the HUD. Used for "Something stirs here", the safety notice and develop prompts.

### Toast
A paper-light strip (min height 56) with a 40 dp coloured icon cell on the left (`magic` for news, `fog` for a gentle miss, `action` for a gain) and a heading plus an optional tag line. Arrives with the drop-and-squash, stays 2.5 s, and leaves upward. Copy: "Something stirs here", "Nothing stirs here… try something stranger.", "+1 Engineer".

### Loading and developing
- **Hex trail:** four small tiles nested like the map; they fill with `action` one after another (1.2 s loop, held frames). Used for walking, loading the map and sending a find. Always next to a line saying what's happening.
- **Snapshot card:** a 112 dp paper-light print with a 100 dp image well and a tag caption. Three states:
  - **Saved** (no signal): fog well with the offline glyph.
  - **Developing:** the checker dissolve over the creature, caption "Developing…".
  - **Developed:** the creature on its tile against a tier-tinted sky, caption with its name.
- "Develop now" is a full-width `go` button under the queue.

### XP bar, level gem, title banner
- **XP bar:** a 20 dp track in `fog.shade` (recessed: `paper.shade` band at the top), a `go` fill with light and shade bands, ink notches every 10%, and the ink rim. It fills in 12 steps. `+N XP` floats beside it in yellow with the ink outline.
- **Level gem:** the 52 × 60 yellow gem (`gem-level.png`) with the level number in Jersey 38 and a 2 dp light text shadow.
- **Title banner:** a leather band (Jersey 24, paper-light text, shade text shadow) with two notched ribbon tails tucked 8 dp behind and below it. The title is the player's two strongest roles, e.g. "Naturalist-Architect".

### Chips
36 dp tall, notched rim, a 32 dp icon on the left and `tag` text in `ink`.
- **Offline-ready** (`offline`): the app can work here with no signal (maps, catalogue and model cached).
- **Develop queue** (`magic.light`): "2 to develop".
- **Not ready** (fog, dashed, faded icon): "Maps not saved".

### The "!" marker (AR)
`marker.png` (60 × 72): a yellow gem with a bold ink "!", an ink rim, a soft plum shadow below it and two twinkling sparkles. It bobs (motion rule 5). A dashed yellow **ring** (`ring.png`, a tile outline) marks where the object meets the surface; it's the hit-test point the marker floats 0.15 m above (SPEC → AR). Above the AR view, a `tag` hint with the ink outline says "Point at the !". Viewfinder corners are 4 dp paper-light brackets, 16 dp in from the edges.

### Local card (tier frames)
184 dp wide. A tier-coloured frame (8 dp, lit top-left, shaded bottom-right) around a paper card:
- the head: a tier tag (`tier.light` fill) and the catalogue number (`001`);
- the stage (156 dp): a tier-tinted sky, the terrain tile and the creature at 128 dp, plus the tier's effects;
- the name in Jersey 28, the family and a role square with the role name in `tag`, and the lore line in `body` `inkSoft`.
Tier effects as in the tier table. Cards in a row stretch to the tallest.

### Loot item slot vs family badge slot
- **Item slot (square: things you carry):** 64 × 64, `fog.light` face, recessed with a shade band inside the top-left, a 32 dp item icon, a 4 dp tier band along the bottom, the tier gem pip over the top-right corner (uncommon and up), and a count (`×2`) in `tag`. Empty: fog, dashed rim, no band.
- **Family badge slot (hex medal: one per family, earned once):** 60 × 88, a gem in the role colour with the family glyph on its face and two leather ribbon tails. Unearned: a dashed gem recess on fog with "???".

### Field journal grid
The journal is a little map. Each slot (116 × 168) is a **tile** of the terrain where you met the Local, and slots nest like the map's hexes: a column stride of 87 dp (¾ of a tile), with every second column dropped 30 dp. Four columns fit 380 dp.
- **Met:** the terrain tile (`plate-<terrain>-56.png`) with the creature (96 dp) standing on it and a paper-light name tag on the tile's front edge: `001 CONEY`. A new find gets a yellow "New" tag.
- **Unmet:** a dashed fog tile with the species' silhouette (`fog.shade` fill, dashed ink rim) and `004 ???`.
- The header shows progress: "5 / 22 met".

### Place stamp
180 × 92: a tile outline in stamp ink (solid outside, dashed inside), with the place in Jersey 28 caps and the area code and date in `tag`. A Local's card is stamped with the real place you met it. An undocumented hex stamps "Uncharted · No story yet" in `magic.shade`. Stamps never rotate: rotated pixel art breaks the grid.

### HUD bar
Full-width paper bar, 84 dp plus a 24 dp gesture inset, with an ink top rim, a plum shadow above it and a dashed seam 6 dp below the top. Three slots: 56 dp icon keys with `tag` labels at the edges, and the raised tile key in the centre. Exactly one key glows (sparkles) when it is the thing to press next, e.g. AR after "Something stirs here".

### Profile header
On paper under the status bar: the level gem on the left, the title banner and the XP bar to its right, with a plum shadow over the map. 120 dp tall including the status bar.

## Don't
- No blur, gradients for shading, glassy highlights, drop-shadow blur or grey.
- No rounded corners, and no rotation or non-integer scaling of pixel art.
- No camera, shutter or photo affordances (P2).
- No banner or badge that marks demo or fixture mode (C2).
- Don't add a hue: extend a ramp in `style.json` first, saturated and warm.
