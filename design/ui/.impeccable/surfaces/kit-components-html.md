---
version: 1
slug: "kit-components-html"
primary_target: "kit/components.html"
related_targets: []
---

---
version: 1
slug: "kit-components-html"
primary_target: "kit/components.html"
related_targets: []
---

# Surface brief: the app UI (screens, kit, prototype)

Scope: every app screen in `design/screens/` (21 mockups), the kit in `design/ui/kit/`, and the clickable prototype in `design/prototype/`. Mode: Operate, with Experience moments (pop-out, loot, level-up) where the chrome steps aside.

Audience and job: a player walking outdoors one-handed (and judges watching the demo phone) who must always know the one next step: Walk, Look around, Interact, Got it.
Constraints: P2 (no camera affordances), C2 (no dead ends, no fallback banners), touch targets ≥ 48 dp, AA contrast outdoors, reduce-motion.
Confirmed answers (2026-11-29): the map's round primary context-swaps (Walk at rest, Look around after "Something stirs here"); the HUD is one quiet line; pop-out, loot and level-up are full-bleed moments.

## Direction contract
THESIS: Everything you find develops. The chrome is quiet fibre paper and silver ink; the world (map, Locals, player, loot) comes up out of it in full colour. It refuses the category default: a loud cartoon HUD of chunky bevelled buttons, badges and banners.
OWN-WORLD: Warm fibre paper #f2ede4 ground ruled as graph paper, brighter #fbf9f4 prints with a white border, silver-black ink #1e1b17 for type, 2 dp outlines, round keys and pill buttons; one safelight amber #f2b33d only for the live thing (the "!", your hex, what just changed), always paired with ink. Atkinson Hyperlegible Next for words, Atkinson Hyperlegible Mono for every figure. 28 dp sheet tops with an inked edge, a faint paper grain, cross-hatched shadow bands under prints and cards, nothing blurred.
STORY: The player sees the streets they've walked in colour on an otherwise latent paper map, reads one quiet line of level and title, presses the one round button, and watches each find develop from paper into a Local that drops its loot.
FIRST VIEWPORT: Map screen at 412 × 915. Status bar; a 64 dp HUD line (level figure, dual title, XP figures right-aligned, a 4 dp XP rule under it); the map edge to edge, walked hexes in colour, the rest latent; the player on an amber-outlined hex; a 28 dp-topped paper sheet in the bottom 220 dp with one prompt line and three keys: Journal (56 dp circle, left), the 88 dp ink disc (Walk, or Look around after something stirs) in the centre, and the other action (56 dp circle, right).
FORM: Darkroom Print, candidate 5 of 7 on the grounded list; seed:7180717c86c102d1. Signature interaction: Develop: images come up from paper, latent silver to full density, then colour floods out from the subject (snapshots, newly entered hexes, new journal entries, the level number). Motion grammar: one duration family (200, 400, 1200 ms), one exponential ease-out; chrome never bounces, only the Locals do.
Raise (art owner's reference 15, 2026-11-29): the world is kept as a hand-drawn field notebook: graph-paper grounds in faint cyan and teal, sheets and prints as plain paper cut-outs, scratchy ink hatching for pressed states and a cross-hatched band as the only shadow, slightly imperfect inked strokes on outlines, rings, rules and icons (never text), pictogram glyphs (the "!" bubble, drawn tier triangles), and a dithered pixel edge where the map develops. Chrome stays paper, ink and amber; the grid ink is paper, not an accent.
Raises: (j-card) every row carries its measure right-aligned in tabular figures; (metro) type and space do the dividing, no boxes or rules where a size step will do; (zoo map) one motion grammar; (botanical folio) fixed registration: every Local at one scale on one baseline in the journal, card and pop-out; (datamatics) chrome ink at full strength, rank by size and weight, never faded text.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved
- The product name (splash title is live text).
- Night scheme: tokens exist (`scheme.night`); no night mockups yet.
