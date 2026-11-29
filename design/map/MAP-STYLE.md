# Map style: hand-drawn hex map

Decided with the art owner, 2026-11-28. The map is a board of **H3 res-9 hexes**, the same cells the game already uses. Each hex shows a pre-rendered pixel-art tile chosen from the real terrain under it. Everything on the map is modelled in 3D in the creature pipeline and rendered to pixel art with ink outlines, so the map, the player sprite and the creatures share one look.

## The reference (described, because the image isn't public)
A top-down 3/4 view of a hex board:
- **Hex fills:** muted olive, ochre, terracotta and dusty-pink earth, each painted with small dark grass tufts.
- **Borders and height:** dashed ink lines between hexes, and raised brown log or cliff edges where the ground steps up.
- **Water:** a dark-teal sea with a pale inked shoreline.
- **Trees and props:** dense clumps of dark-green round trees with ink outlines, small props scattered around (leaves, flowers, a lantern), and clusters of little characters.
- **Highlight:** one glowing yellow hex for the current or selected tile.
- **Rendering:** every 3D object has an inky black rim outline.

## Rules
1. **Grid:** one tile per H3 res-9 hex, drawn as a flat-top-down 3/4 projection. Hex borders are dashed ink lines.
2. **Ink outlines:** every 3D object on the map (trees, props, cliff edges, buildings, the player) has an ink outline, drawn live by the app's post-process (#241) wherever neighbouring art pixels belong to different objects, the one in front taking the line (the object-ID atlas, `README.md` → The object-ID atlas). Nothing bakes ink into the assets: they're captured smooth (`render.smooth`). The ground has no ID of its own, so a path, a lawn or a square on it takes no outline. Outlines are style only and never change colour.
3. **Muted earthy palette:** map colours are desaturated cousins of the creature ramps, the same hues at lower saturation, so creatures, the player and hint areas read clearly on top. The full ramp is in `map-style.json` (to be written with the tile issue).
4. **Painted fills:** each tile fill is toned (light, base, shade) with a cartoon texture pass of a few **large** shapes (bold grass-tuft marks, soft patches), like the creatures. No specks, grain or single-pixel noise (AGENTS.md P3).
5. **Height:** if a neighbouring hex is higher by more than a set step (from the DEM), the shared edge gets a raised cliff or log edge. Water hexes sit lowest.
6. **Decor:** each tile gets 0–4 seeded decor props from its terrain type (tufts, leaves, flowers, rocks). The seed comes from the hex id, so a hex always looks the same.
7. **Fog:** unexplored hexes are covered by a soft parchment fog with an ink-hatched edge. Hidden-gem hints and dead-zone hints mark a whole hex, never an exact point (secrecy, P1). A hint hex has no mark of its own on the board, no rim and no fill: fireflies gather over it, and one small paper-and-ink speech bubble, "✦ Uncharted?", stands over each group of hints. A dead zone is faint hatching in its ramp's shade on its ground (or its fog), under every prop and the player, with no fill, as in `design/screens/map-offline.png`, with a "No signal" bubble. The bubbles are drawn in the UI layer, crisp over the post-processed world; the hatching takes no object ID, so the post-process doesn't ink it again. The world moves gently (#386): the fog's paper drifts in faint patches and its dithered edge breathes, the grass sways, and a few particles drift by (petals and leaves over green, fireflies over a hint, chimney puffs over town, dust at the player's feet), from a pool of at most 12, pixelated with the world and never inked; under reduced motion it all stands still.
8. **Highlight:** the player's current hex glows warm yellow, as in the reference.
9. **Pixel scale:** the pixels come from the app's post-process too, which pixelates the world layer to one art-pixel grid (#241). The map is captured smooth and antialiased at 1× art density, 128 px a hex (230.4 px/m), an art pixel a board pixel: the post-process samples the art grid, so more would only cost GPU memory (#369, the AR out-of-memory crash on #365). It's drawn with linear sampling, into a layer at art-pixel resolution, one pixel an art pixel, which the post-process inks there and blows up to the screen with nearest sampling (`PixelInk`, `post.ts` → `artLayer`): the same look, at about a ninth of a full-screen layer's memory at 3 device pixels an art pixel. The player token keeps its own sprite density, not the map's: a smooth 128 px sheet with no ink (`creatures:sprites`, `sprites.smooth`), drawn at the idle clip's size on a 128 px hex scaled to the board's (about 80 px tall there), every other clip at idle's scale, and pixelated and inked by the same pass.

## Terrain types → data (from the dataset audit)
| Tile type | Look | Data rule (per hex, modal class or flags) |
|---|---|---|
| grass | olive with tufts | ESA WorldCover grassland, or Overture `land_use` park / recreation |
| field | ochre with furrows | WorldCover cropland, or `land_use` farmland / allotments |
| woodland | olive ground plus dense tree clumps | WorldCover tree cover, or `land_use` forest / wood |
| moor | dusty pink-brown with heather specks | WorldCover shrubland / moss and lichen / bare (the Peak edge) |
| water | deep teal with a pale shoreline | Overture `water`, OSM `natural=water`, `waterway=river|canal` |
| path / street | terracotta earth or pale cobble | high density of footway, path or residential segments (Overture transportation) |
| town | a dense storybook village on warm earth: six to eleven tall, narrow cream houses packed under overlapping brown or terracotta hat roofs, some up on terraces, with bushes and orange shrubs in the gaps and a path winding through; cosy background props, a few large shapes each | WorldCover built-up plus Overture building footprints (height decides block size) |
| landmark | the tile of its type plus an icon prop (the town's is a cream church with a tall terracotta spire) | Historic England listed buildings, churches, viewpoints, peaks, trig pillars |
| height | cliff or log edges between hexes | Copernicus DEM: mean elevation per hex, with an edge where the step exceeds a threshold |

Density props: Kontur population scales town clutter. Overture places (cafés, pubs) can add small shop props.
