---
name: Off the Grid (name TBD)
description: The darkroom print, kept as a hand-drawn field notebook. Paper and ink chrome around a full-colour world.
colors:
  paper: "#f2ede4"
  paper-bright: "#fbf9f4"
  paper-dim: "#e4dccd"
  ink: "#1e1b17"
  ink-soft: "#504a43"
  line: "#cfc6b6"
  safelight-amber: "#f2b33d"
  scrim: "rgba(30, 27, 23, 0.55)"
  scrim-light: "rgba(242, 237, 228, 0.94)"
  grid-ink-cyan: "#62b2be"
  grid-ink-teal: "#46968c"
  tier-common-sky: "#e9e4ee"
  tier-common-glow: "#d8c8e0"
  tier-uncommon-sky: "#d9eef6"
  tier-uncommon-glow: "#3fb6f2"
  tier-rare-sky: "#e6dcf7"
  tier-rare-glow: "#8a6cff"
  tier-legendary-sky: "#f8ecc8"
  tier-legendary-glow: "#ffc21a"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 800
    lineHeight: "48px"
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: "34px"
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    lineHeight: "26px"
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: "25px"
  body-strong:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: "25px"
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: "20px"
    letterSpacing: "0.006em"
  caption:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "19px"
  figure:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: "20px"
    fontFeature: "tnum"
  figure-small:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "18px"
    letterSpacing: "0.015em"
    fontFeature: "tnum"
  figure-large:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
    fontSize: "96px"
    fontWeight: 500
    lineHeight: "96px"
    letterSpacing: "-4px"
rounded:
  print-s: "3px"
  print: "4px"
  snack: "16px"
  hint: "22px"
  sheet: "28px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  margin: "20px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-primary-large:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 32px"
    height: "64px"
  button-quiet:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-paper:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 28px"
    height: "56px"
  button-disabled:
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.pill}"
    height: "56px"
  button-text:
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "48px"
  key:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    size: "56px"
  disc:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    size: "88px"
  chip:
    backgroundColor: "{colors.scrim-light}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 12px 0 8px"
    height: "32px"
  tag:
    backgroundColor: "{colors.safelight-amber}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "22px"
  snackbar:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.snack}"
    padding: "10px 8px 10px 18px"
    height: "56px"
  sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "20px 20px 40px"
  print:
    backgroundColor: "{colors.paper-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.print}"
    padding: "12px"
  hud-level:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.figure}"
    rounded: "{rounded.pill}"
    size: "36px"
  ar-hint:
    backgroundColor: "{colors.scrim-light}"
    textColor: "{colors.ink}"
    rounded: "{rounded.hint}"
    padding: "10px 20px"
---

# Design System: Off the Grid (name TBD)

Sources of truth: `tokens.json` (read by `mobile/` `theme.ts`; dp and sp), mirrored as custom properties in `kit/ui.css`; the kit page `kit/components.html` (`components.png`); the 21 screens in `design/screens/`; the clickable prototype in `design/prototype/`. In the mockups 1 CSS px = 1 dp (type: 1 sp). Rebuild rasters with `design/screens/tools/build-assets.py`, re-shoot with `design/screens/tools/shoot.mjs`.

## Overview

**Creative North Star: "The Darkroom Print, kept as a Field Notebook"**

Everything you find develops. The chrome is warm fibre paper ruled as graph paper, with silver-black ink drawn by hand. The world (the hex map, the Locals, the player, the loot) comes up out of that paper in full colour. Chrome is near-monochrome so the world can be the colour, and it refuses the category default of a loud cartoon HUD with chunky bevelled buttons, badges and banners (the rejected v1 field-journal pixel UI).

Density is low and one-handed: each screen has one next step (Walk, Open AR, Interact, Got it) in the thumb zone, a single primary, and quiet secondaries. Pop-out, loot and level-up are full-bleed moments where the chrome steps aside. Rank comes from size and weight, never from fading text.

The notebook's hand shows in strokes, not in text: outlines, rings, rules and icons carry a slight inked waver; pressed states and the only shadow are ink hatching. Nothing is blurred.

**Key Characteristics:**
- Graph-paper ground, plain-paper cut-outs (sheets, prints, cards) laid on it.
- Paper, ink and one accent, safelight amber, which marks the live thing and always sits with ink.
- Full colour only in the world art; tier colour lives with the creature.
- Atkinson Hyperlegible Next for words, Atkinson Hyperlegible Mono for numerals only.
- One signature move, the develop: latent, then silver, then colour.
- One motion grammar (200 / 400 / 1200 ms, one ease-out); chrome never bounces.

## Colors

A warm paper-and-silver-ink chrome with a single safelight amber; the only saturated colour belongs to the world.

### Primary
- **Safelight Amber** (`safelight-amber`): the live thing. The "!" marker when it is centred, the player's hex outline and the dashed target hex, the woken disc's ring and sparkles, the XP just gained, the "New" and "+1 tier" tags, the snackbar's action. It is always paired with ink: ink glyph on amber, amber on an ink surface, or an amber stroke beside an ink stroke.

### Neutral
- **Fibre Paper** (`paper`): every page ground, the sheet, keys, text on ink (`onInk`).
- **Print White** (`paper-bright`): prints, loot token discs, map speech bubbles, the paper pill on dark views.
- **Dim Paper** (`paper-dim`): the XP track, the empty print well, the busy ring's track.
- **Silver Ink** (`ink`): all text, every outline, the primary pill and disc, the snackbar, the focus ring. 14.7:1 on paper.
- **Pencil** (`ink-soft`): disabled labels and dashed "not yet" outlines only.
- **Ruled Line** (`line`): ruled rows and table rules only.
- **Scrims** (`scrim`, `scrim-light`): ink at 55% behind the develop print; paper at 94% under chips, AR hints and floating keys so they read over any feed.
- **Grid Ink** (`grid-ink-cyan`, `grid-ink-teal`): the faint graph-paper lines baked into the grid tiles. It is paper, not an accent, and never colours a control or text.

### World colour (tier)
Each tier has a **sky** (the card's art-window ground) and a **glow** (hard-edged rings under the Local in AR). These are world colour: they appear only inside the art, never on chrome. `scheme.night` exists in `tokens.json` as tokens only; no night mockups exist yet.

### Named Rules
**The Safelight Rule.** Amber marks the one live thing and always sits with ink. It is never text on paper.

**The World Is the Colour Rule.** Full colour belongs to the map, the Locals, the player and the loot art. Tier colour stays with the creature (the card's sky, the glow in AR); tiers on chrome read by name plus drawn triangles.

**The Full-Strength Ink Rule.** All text is full ink, ranked by size and weight. Pencil (`ink-soft`) is reserved for disabled labels and "not yet" outlines.

## Typography

**Body Font:** Atkinson Hyperlegible Next (Regular 400, Italic 400, SemiBold 600, ExtraBold 800), fallback system-ui
**Label/Mono Font:** Atkinson Hyperlegible Mono (Medium 500), fallback ui-monospace

**Character:** one low-vision-legible humanist family does all the words, from the 44 sp display to 14 sp captions; its mono sibling sets every figure in tabular columns, like a notebook's measurements. Both are OFL 1.1 static instances (see `ATTRIBUTION.md`); in React Native each weight is its own `fontFamily` (`tokens.font`), because Android can't select weights from a variable font.

### Hierarchy
- **Display** (800, 44/48 sp, -0.02em): a Local's name on loot, "Level 7".
- **Headline** (800, 28/34 sp, -0.01em): sheet titles ("Something stirs here"), the new title on level-up.
- **Title** (800, 20/26 sp): section titles in pages; the HUD title is a 19/24 sp variant and the app-bar title a 24/30 sp variant.
- **Body** (400, 17/25 sp): prompts, lore, copy. Body Strong at 600.
- **Label** (600, 15/20 sp): key labels, tiers, row ends. Pills set 17 sp at 800 (19 sp on the large pill).
- **Caption** (400, 14/19 sp): sub-lines, the HUD's XP words, token kinds.
- **Figure** (Mono 500, 15/20 sp, tabular): levels, XP, counts, catalogue numbers, times, dates, grid refs. Figure Small 13/18 sp; Figure Large 96/96 sp.

### Named Rules
**The Numerals-Only Mono Rule.** Mono sets numerals only; the words beside them stay in the text face ("**224 / 350** XP", "No. **002**").

**The Measure Rule.** Every row carries its measure right-aligned in tabular figures.

## Layout

A single 412 × 915 dp portrait frame (the demo phone at DPR 2.625), 20 dp side margins, a 28 dp status bar and 24 dp gesture area. The spacing scale is 4 / 8 / 12 / 16 / 24 / 32 / 48 dp.

- **Map:** the map runs edge to edge; the HUD is one quiet line at the top (a 36 dp ink level disc, the dual title, XP figures right-aligned, a 4 dp XP rule under it) over a paper fade, never a box; status chips sit below it at the right; the sheet holds the bottom with one prompt line and three keys: Journal (56 dp) left, the 88 dp disc centre, AR (56 dp) right.
- **AR:** the feed is full-bleed; a hint pill at top centre, a close key top left, the large Interact pill bottom centre with a floating Journal key to its right.
- **Pages (journal, card, profile, credits):** a 92 dp app bar with a back key, content at the margin, a foot bar fading from paper over the last 22 dp. Reading pages use the quieter grid tile so it never reads as rules through the rows.
- **Full-bleed moments:** pop-out, loot and level-up drop the HUD and sheet; content stacks at the bottom of the frame above a single primary.
- **Space divides.** Type and space do the dividing; a hand-drawn rule appears only where a list needs one.
- **Fixed registration.** Every Local is drawn at one scale on one baseline (96 dp in the journal, 192 dp on the card, 256 dp on loot), pixel art with nearest-neighbour sampling.
- **Touch:** every target is at least 48 dp (`size.touchMin`); keys are 56 dp, the disc 88 dp, pills 56 dp (64 dp large). The whole key column, label included, is the target.

## Elevation & Depth

Nothing is blurred anywhere. Depth is paper laid on paper and drawn with ink.

- **Sheet:** a 2 dp inked top edge on a 28 dp-radius cut-out, no shadow.
- **Print and card:** a 1.5 dp inked outline and a cross-hatched band offset 8 dp down and right (4 dp on the small print), at 85% opacity.
- **Pressed:** the hatch tile fills the pressed key, quiet pill, text button or journal tile, with a 0.94 to 0.97 scale.
- **Over the world:** chips, hints and floating keys sit on the 94% paper scrim; the develop print sits over the feed dimmed by the 55% ink scrim.
- **Tier glow (world):** hard rings, 3 dp solid then 9 dp at 35%, never bloom.

### Named Rules
**The Hatch-Not-Blur Rule.** The only shadow is the cross-hatched band; the only pressed fill is the hatch. No blurred shadow, ever.

### React Native mapping
Hatch, cross-hatch, grain and both grids are tiled PNGs drawn at 3 px per dp: set each tile's size in dp (grid and grid-quiet 128, grain 256, hatch and cross-hatch 48) with `resizeMode="repeat"` so they never upscale. The grid is on page grounds and the map only, never on sheets, prints or cards.

## Shapes

Round keys and discs, full pill buttons and chips, 28 dp sheet tops, nearly square prints (4 dp; 3 dp small), a 16 dp snackbar. Strokes are 1 dp hair, 1.5 dp for print outlines, chips and rules, 2 dp bold for keys, sheets and pills, 3 dp for focus (offset 3 dp) and the amber wake ring. Hex outlines on the map follow the board's hexes.

**The Hand-Inked Stroke Rule.** Outlines, rings, rules and icons carry a slight hand-drawn waver (`ink.outlineWobble` 2.4, `ink.iconWobble` 1.1; feTurbulence plus feDisplacementMap as `#ink` and `#ink-fine` in the mockups). Text is never filtered. In the app, draw these as pre-drawn wobbly paths in react-native-svg, not as runtime filters.

Pictograms are notebook glyphs: the "!" is an inked paper speech bubble, tiers are drawn triangles (filled per step of rarity, open for the rest), and the four-point sparkle marks what is new or waking, never decoration at rest.

## Components

### Buttons
Calm, inked and round. One primary per screen.
- **Primary pill:** ink fill, paper text, 56 dp tall, min 156 dp wide; the large variant (64 dp) carries Interact and Continue, flanked by paper sparkles.
- **Quiet pill:** a 2 dp ink outline, transparent; hatched when pressed. **Paper pill:** the primary on dark views (loot's Got it).
- **Text button:** 48 dp, 600 weight, for the secondary beside a pill ("Not now", "Journal"); hatched when pressed.
- **Disabled ("not yet"):** a 2 dp dashed pencil outline with pencil words, weight 600.
- **Focus:** a 3 dp ink outline offset 3 dp (paper on dark).

### The Disc (map primary)
An 88 dp ink circle with the icon and label inside. It context-swaps: **Walk** at rest; **Walking** with a busy ink arc on a paper-dim track; **Open AR** after "Something stirs here", with an amber wake ring and three amber sparkles.

### Keys
56 dp paper circles with a 2 dp ink ring and the label underneath; the bare 48 dp variant has no label (back, close, AR's journal); the floating variant sits on the paper scrim.

### Chips and Tags
- **Chip:** status only, never a button. 32 dp, paper scrim, 1.5 dp ink outline, 18 dp icon; the queue chip adds an amber dot ringed in ink ("**2** to develop").
- **Tag:** the only filled label, amber with an ink ring and ink text, meaning "just now" ("New", "+1 tier", "+40 XP").

### Cards / Containers
- **Sheet:** paper with grain (no grid), 28 dp top corners, inked top edge, 20 / 20 / 40 dp padding; actions right-aligned with the pill taking the space.
- **Print:** print white with an even 12 dp border, the well inside, caption below (place left, figures right), cross-hatched band.
- **Card art window:** the Local on its tier sky inside a print, standing on a 10% ink ground ellipse.
- **Journal tile:** no box. The Local on a hairline ink baseline, name (600) and Mono number under it; unmet Locals are 10% silhouettes with "???".

### Navigation
No tab bar. The map sheet's keys and the round primary are the navigation; pages return through a back key in the app bar; the HUD itself opens the profile.

### HUD and XP
One line: a 36 dp ink level disc in Mono, the dual title (800, 19 sp), XP figures right-aligned. The XP rule is 4 dp (8 dp on level-up): ink is earned, amber is what this find just added.

### Snackbar and Progress
Ink snackbar, paper text, at most one amber action ("Try again"). Progress is an indeterminate 2 dp line, always beside words saying what is happening.

### AR overlays
The "!" marker (52 × 62 dp speech bubble, print white, 2.5 dp ink) bobs over its object; centred, it fills amber with an amber ping ring, its dashed table spot goes solid amber, and the aim brackets turn amber. A miss leaves a dashed "?" bubble. The hint pill sits on the paper scrim.

### Loot token
A 72 dp print-white disc with a 2 dp ink ring holding a 48 dp pixel icon, name and kind under it, an optional tag at its shoulder.

### Icons
Monoline on a 24 dp grid, 2 dp round stroke, `currentColor`, drawn with the fine ink waver (18 and 28 dp variants). The set: journal, look, walk, close, back, next, profile, info, offlineReady, noSignal, develop, retry, hex, check, eyeUp, tell, map, clock, and waypoints (an 8-pointed star, drawn before a Waypoints figure in place of the word). In the app they are react-native-svg components with the same paths.

### The Develop (signature)
Latent (grayscale, contrast 0.35, brightness 1.55, opacity 0.35) to silver over the first 60% of 1200 ms, then colour floods outward from the subject, on the one ease-out. It applies to snapshots, newly entered hexes, new journal entries and the level number. On the map the developing edge breaks into a dither of board pixels, never a soft fade. While waiting for the server, the print breathes between latent and a lighter silver over 2400 ms. **Two layers (#241):** the world layer (map, player, Locals' 2D frames, loot art) gets the app's live pixel-and-ink post-process and the chrome never does, so the develop runs on the world's source colour before that pass, and its ink lines stay full strength from latent on. Timings in `design/motion.md`.

### Motion
One grammar: 200 ms quick (presses, swaps), 400 ms base (rise, settle), 1200 ms develop, all on `cubic-bezier(0.2, 0.8, 0.2, 1)` (an ease-in only for leaving). Chrome never bounces; only the Locals do (their popout, idle and happy clips). Reduce motion: loops stop on their first frame, one-shots jump to their end state, and the pop-out becomes a 200 ms scale from 0.9 to 1.

## Do's and Don'ts

### Do:
- **Do** keep one primary per screen: the ink pill, or the 88 dp disc on the map.
- **Do** pair every use of safelight amber with ink.
- **Do** read tiers by name plus drawn triangles; keep tier colour inside the art.
- **Do** set every numeral in Atkinson Hyperlegible Mono with tabular figures, and right-align each row's measure.
- **Do** reveal anything newly found with the develop (latent, silver, colour), with the dithered pixel edge on the map.
- **Do** make every target at least 48 dp, and honour reduce motion.
- **Do** show depth with the inked sheet edge, the cross-hatched band offset 8 dp, and hatched pressed states.
- **Do** step the grid back (grid-quiet) on reading pages, and keep sheets, prints and cards plain paper.

### Don't:
- **Don't** add a camera, shutter or photo affordance anywhere (P2); Interact grabs the AR view in place.
- **Don't** add a banner, badge or marker for a fallback (C2); fallbacks log, the UI stays minimal.
- **Don't** set amber as text on paper, or use the grid ink as an accent.
- **Don't** use `ink-soft` for anything but disabled labels and "not yet" outlines; never fade secondary text.
- **Don't** use a blurred shadow, glow bloom or plain opacity fade for a reveal.
- **Don't** apply the ink waver to text.
- **Don't** bounce chrome; only the Locals bounce.
- **Don't** box what space can divide.

## Known issues and follow-ups
- **motion.md** (#40) is rewritten in this system's terms: the develop, the dithered edge, the two layers (#241), the pop-out and the loot reveal. Its four flags for the AR owner (#20) are listed at its end.
- **Finish review.** The finish reviewer ran 3 rounds (recapture, fix, fix). After the last verdict the map's speech-bubble placement was fixed but not re-reviewed.
- **Map extent.** The bare graph paper beyond the demo board is the board's real extent, kept on purpose.
- **Open, not mocked:** the product name (the splash title is live text) and the night scheme (tokens only).
