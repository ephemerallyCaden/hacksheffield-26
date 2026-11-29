# Map tiles

The hand-drawn hex map (`MAP-STYLE.md`) is built from tile modules like the creatures: each terrain type is a small
three.js module built with the creature kit, rendered by the creature pipeline's renderer with the same top-down 3/4
camera as the sprites (#99). The demo map is captured smooth (`render.smooth`): antialiased, with no ink. Its pixels
and its ink outlines come from the app's live post-process (#241), which pixelates the world layer to one art-pixel
grid and inks it where neighbouring art pixels belong to different objects, the one in front taking the line (from
the object-ID atlas, below). Without `render.smooth`, frames are pixel art with the renderer's own ink edge pass.

## Layout

```
design/map/
  MAP-STYLE.md     the style, decided with the art owner
  map-style.json   the map palette and render settings (see below)
  src/<tile>.mjs   one module per tile type (starters: grass, field, woodland, moor, water, path, town)
  out/             build output, not committed: tiles.png, tiles.json, tiles-ids.png, preview.png, preview.json
```

## Commands

Run these from the repo root.

| Command | What it does |
|---|---|
| `npm run map:tiles` | Renders every tile type and variant in `src/`, and every edge piece, into one atlas, `out/tiles.png`, plus `out/tiles.json`, and with `render.smooth` its object IDs, `out/tiles-ids.png`. Fails, naming the tile, if any tile breaks the `palette` check (AGENTS.md P3). |
| `npm run map:preview` | Writes the atlas too, and renders a 7×7 sample board of mixed terrain to `out/preview.png` for art review: a seeded mix of the land tiles, a lake (if there's a `water` tile) with natural shores, and a raised plateau with height edges. `out/preview.json` lists each hex's tile, variant and height, and each edge piece laid over it. |

| `npm run map:demo` | The app's map pack, in `mobile/assets/map/` (#16). `tiles.png` and `tiles.json` are the atlas plus the map's overlays (below) and the prop sprites, holding only the frames the board draws, repacked into a near-square grid so the image fits a phone's largest texture. `demo-board.json` lays out the demo area's real H3 res-9 cells (`fixtures/terrain/sample.v1.json`, see `DEMO-AREA.md`), each hex's tile picked by its OpenStreetMap ground cover (`fixtures/cover/demo.v1.json` from `node pipeline/map-cover.mjs`: green town hexes become grass or woodland, and town takes a kind by its buildings, paving and streets). Every town hex gets a piece of its own (`mobile/src/map/plan.ts`): 1–3 houses in the sparser half of town, 4–6 in the next third and 7–10 only in the densest, by building cover; streets that cross a side only where the town hex beside it has one back, so lanes join from hex to hex; houses in clusters and terraces of 2–5 whose walls touch and roofs overlap, lining the streets out to the edges and over the south-facing sides into the town in front, or round one of the board's one or two squares, with gaps between the clusters (a hex of one house has a cottage); each cluster under one roof colour (mostly brown and terracotta, slate and moss as accents), each house a narrow tall house, a house or a wide cottage under a long roof, seeded in height, width and roof shape, unlike the houses beside it; and lawns, gardens, hedges and trees in the gaps, on cobbled streets. The dashed grid is faint and breaks where a street crosses it. A path also runs through the hexes of the simulated walk, park and woods included, so it reads as one route, and no hex shows the same variant as a neighbour of its terrain. The board is laid out from the cells' H3 local IJ coordinates, turned so north is as near up as flat-top hexes allow (within 30°), one height step per 25 m of elevation, with each hex's tile, variant, edge pieces, neighbours and position in board pixels. `demo-board.png` is that board fully revealed, drawn by the app's own board code, for review. `tiles-ids.png` is the object-ID atlas (below), in `tiles.png`'s layout. With the real streets (`fixtures/streets/`, `pipeline/map-streets.mjs`), every land hex a shown street runs through gets a piece of its own whose paths are those streets cut to it (#332): the named ways and the unnamed footways, paths and steps at least 60 m long, thin by class (`STREET_WIDTH`, `mobile/src/map/fog.ts`), in place of the laid streets above. The town lines them with its houses and keeps everything off them, terrace edges take steps where one crosses, and `streets.png`, the fog's street mask, draws every way at the same widths, raised as each hex's tile lays them, so a street lines up when its hex is revealed. |
| `npm run map:seed` | The explored seed a fresh install starts with revealed (#396), `mobile/assets/map/explored-seed.json` (`tools/map/explored-seed.mjs`): every board hex except the walk's after the Diamond, where it starts (the Cathedral route, #492), and the hint and dead-zone hexes the server gives the board (`src/server/map.ts` over `DEMO_BOUNDS`, from the fixtures), plus neighbourhoods grown a ring at a time round 17 places a student would have walked (the University, the city centre, Division Street, Kelham Island, Broomhill, Ecclesall Road, Crookes, Walkley, Hillsborough, Neepsend, Sharrow, Nether Edge, Hunters Bar, Endcliffe Park, the Botanical Gardens, Park Hill and Heeley; #484) until the seed is 22% of Sheffield's res-9 cells (`fixtures/city/sheffield.v1.json`). Run it again after the board, the walk or the rarity fixture changes. |

All four are deterministic: the same modules and palette give the same bytes. Nothing goes over the network.

## map-style.json

```json
{
  "name": "Map v1",
  "seed": 99,
  "ink": "#2a1f3d",
  "ramps": {
    "grass": { "light": "#…", "base": "#…", "shade": "#…" },
    "cliff": { "light": "#…", "base": "#…", "shade": "#…" }
  },
  "render": { "hexWidth": 80, "pixelsPerMetre": 144, "elevation": 35, "outline": 2, "supersample": 4, "step": 0.08, "background": "#efe6cf" }
}
```

**`ramps`** holds every map colour, by name, as lower-case words joined by hyphens:
- the terrains;
- sub-parts such as `woodland-canopy`, `water-shallow` and `town-roof`;
- the edge pieces' `cliff` and `water-foam` (both required), and optionally `log` (log edges fall back to `cliff`),
  `rock` and `town` (a town wall's stone and coping, falling back to `cliff`) and `water-shallow` (a shoreline's
  shallows fall back to `water-foam`);
- roof colours: town houses take `town-roof` (brown), `terracotta`, `slate` or `moss`; town streets are `cobble`
  and squares `plaza`;
- overlays (`fog`, `highlight`, `deadzone`), whose optional `alpha` is their fill opacity; toning ignores it.
  A dead zone's hatching is drawn in its `shade`, with no fill; a hint hex has no overlay (`MAP-STYLE.md` rule 7);
- any prop colours.

A name can't end in `-light`, `-shade` or `-glow`, the kit's own suffixes.
- Each ramp becomes the kit's palette colours `<name>`, `<name>-light` and `<name>-shade`, so `kit.tone`, `kit.texture`
  and the `palette` check work as they do for creatures.
- `ink` is the outline colour.
- Map ramps are muted cousins of the creature ramps, and their shades still turn in hue (P3).

**`render`** is optional. Each setting has a default:
- `hexWidth`: a hex's width in pixels, corner to corner (80).
- `pixelsPerMetre`: the density (144). Set it to the player sprite's `pixelsPerMetre` (in its `-sprites.json`) so the
  two match. Together they fix the hex's size: its circumradius is `hexWidth / 2 / pixelsPerMetre` metres.
- `elevation`: the camera angle in degrees (35, as the sprites).
- `outline`: the ink in pixels (2).
- `supersample`: rendered this many times larger, then scaled down nearest (4).
- `step`: one height step in metres (0.08).
- `background`: the preview board's background.
- `smooth`: render every frame antialiased (each pixel the mean colour of the samples it covers, its alpha their
  share) with no ink at all, for the app's pixel and ink post-process (#241). Off by default; the demo map sets it.

## A tile module

```js
export const meta = { id: "grass", name: "Grass", variants: 3, edge: "log" };

export default function build({ THREE, kit, tile }) {
  const root = new THREE.Group();
  const ground = tile.ground("grass");
  kit.texture(ground, "patches", { colour: "grass-light" });
  root.add(ground);
  for (const [x, z] of tile.spots(1 + Math.floor(kit.random() * 4))) {
    const tuft = kit.cone(0.03, 0.06, "grass", { segments: 5 });
    tuft.position.set(x, 0.03, z);
    root.add(kit.tone(tuft));
  }
  return root;
}
```

**The module:**
- **`meta`:** `id` (the file name, and not an edge style's name), `name`, `variants` (1–16, default 1), and `edge`:
  the height edge this terrain uses where it drops to lower land, `cliff` (the default) or `log`. Where it meets
  water it slopes down instead (see the edge pieces below). The tile with id `water` is the water. `landmarks`
  (optional) names the variant that shows a landmark, by its type in `contracts/terrain.ts` (town: `{ church: 3 }`):
  a board shows it only in the hexes it lists as landmarks (the demo lists Sheffield Cathedral) and picks every other
  hex's variant from the rest. `kinds` (optional, one per variant) says what each variant is, such as town's
  `dense`, `mid`, `sparse`, `square` and `street`: a board picks a hex's kind from its ground cover (`tileKind` in
  `mobile/src/map/layout.ts`), then one of that kind's variants.
- **Seeding:** each variant builds with a kit seeded from `seed`, the id and the variant, so a hex always looks the
  same. `Math.random` is seeded too, while the module loads and while it builds.
- **Coordinates:** the hex centre is at the origin, its top at y = 0, north towards −Z and south (towards the camera)
  towards +Z.

**`tile` helpers:**
- `tile.ground(colour, { relief })`: a flat-top hex ground in a ramp colour.
  - It is subdivided and bumped by up to `relief` metres (default 0.012; its edges stay flat so neighbours meet).
  - It is toned so its fill paints in light, base and shade.
  - Texture it with `kit.texture`. Use large shapes only, such as `patches` or bold `stripes`: the `palette` check
    rejects grain, specks under 0.012 m, grime and scuffs.
- `tile.spots(count, { inset })`: up to `count` seeded `[x, z]` spots inside the hex, kept `inset` (a share of the
  apothem, default 0.3) off its edges and apart, for decor (MAP-STYLE rule 6: 0–4 props). Props are never clipped to
  the hex: a low inset (the woodland starter uses 0.1) lets canopies and roofs overhang the neighbours.
- `tile.ground` names its mesh `ground`. The atlas renders that mesh as the ground layer and everything else as props.
- `tile.radius` and `tile.variant`.
- `tile.plan`: for a piece made for one hex (`renderAtlas`'s `plans`, which `map:demo` uses for town and for each hex
  on the walk), that hex's layout, else undefined. Town builds from it instead of its variant (see `src/town.mjs`);
  grass and woodland lay its `paths` with `tile.paths()`, and `tile.spots` keeps their decor off them.
- `tile.path(points, width, { lift, colour })` and `tile.paths({ lift, colour })`: a path strip on the ground layer,
  and the plan's.

## Props drawn on their own

`props/<id>.mjs` modules have the same shape as tile modules (`meta` with `id`, `name` and `variants`, and a default
`build`), but each builds one prop with its pivot at the origin, such as `props/tall-grass.mjs`, a clump of tall
grass. `map:demo` renders each variant into the atlas's `sprites[id]`, in the shared frame with the pivot at the
anchor, so the app can turn it about its base. The board's `grass` lists the clumps on the grass and moor hexes
(seeded per hex, off the paths); the app leans them away from the player on springs (`mobile/src/map/grass.ts`).
`props/tree.mjs` is the town's tree (#403): a town hex's trees with no house just in front of them come out of its piece
into the board's `plants`, each a variant scaled to its size, drawn right after its hex's props and swaying about its
base in a slow wind with gusts rolling east (`windAngle`); the rest stay baked, so no tree is drawn over a house.

## The atlas

Every piece shares one frame, `frame` [w, h], with the hex centre at pixel `anchor`. To lay a hex out, draw its frame
with `anchor` on the hex's screen position. `board` in `tiles.json` gives the pitches in pixels. A flat-top hex at
column `q`, row `r` (odd columns shifted half a row south), `height` steps up, sits at:
- x = `q · board.column`;
- y = `(r + (q odd ? ½ : 0)) · board.row − height · board.rise`.

Props stick out beyond the hex, as on the reference map: tree canopies, buildings and roofs, rocks and the cliff and
log edges are taller than the hex and overhang its neighbours. So the frame is bigger than the hex on every side the
props reach, and every tile comes in two layers as well as whole:
- **`layers.ground`**: the hex ground with its dashed border.
- **`layers.props`**: everything on it, with solid rims, unclipped.

Draw the board in two passes, each back to front (north rows first, then by column):
1. for each land hex in turn, its ground layer, then its banks (`bank-<tile>-<variant>`); then for each water hex in
   turn, its ground layer, then its shorelines (`shore`);
2. for each hex in turn, its height edges (`cliff`, `log`), then its props layer.

A canopy then spills over the ground of the hex in front, and the props of that hex still stand in front of it. A
bank behind a lake slopes down to the water's edge. A lake, a step lower, covers the far edge of the land in front of
it, up to where that land's bank turns away out of sight, so its shallows and foam show whole on every side.
`tiles[type][variant]` is the whole tile, for anywhere one tile is shown on its own. That's what `map:preview` does,
from `tiles.json` alone.

`tiles.json` holds:
- the frame and anchor, `pixelsPerMetre`;
- `hex` (`width`, `radius`, `step`) and `board` (`column`, `row`, `rise`);
- `sides`: `n`, `ne`, `se`, `s`, `sw`, `nw`, clockwise from north;
- `{ x, y, w, h }` rects in the atlas for `tiles[type][variant]`, `layers.ground[type][variant]`,
  `layers.props[type][variant]` and `edges[style][side]`.

The app's `tiles.json` (`map:demo`) also has the map's `background` and `overlays`, drawn in the same frame
(`MAP-STYLE.md` rules 7 and 8):
- `fog[0]`: an unrevealed hex, parchment with a few large lighter patches; `fog[1]`: plain parchment, stacked under a
  raised fogged hex down to the hexes in front of it, so it never floats. Fog reaches a pixel past the hex, so
  fogged neighbours meet without a seam;
- `fog-edge[side]`: diagonal hatching in the fog's shade just inside a fogged hex's side, where it meets a revealed
  hex (no ink: the app's post-process inks it);
- `highlight[0]`: the player's hex, `highlight` at its `alpha` with a bright rim, drawn over the hex's ground and
  under its props;
- `deadzone[0]`: a dead-zone hex, faint hatching. The board draws it on its hex's ground (or its fog), under every
  prop and the player, and the map screen puts a "No signal" speech bubble over it. A hint hex has no overlay: the
  board's fireflies gather over it, and the map screen puts one "✦ Uncharted?" bubble over each group of hints.

**Edge pieces** go over a tile, along one side:
- `cliff`, `log` and `rise` hang from the rim of a raised hex where its neighbour on that side is lower land. Never at water. `rise` is a soft grass bank, for park and open country (grass, field, woodland; #378), not a fence. A height edge draws by where it lies: one on a hex's back sides behind anything standing in the hex, one on its front sides in front.
- `wall` and `steps` do the same on a board that knows its streets (`map:demo`): `wall` wherever town is on either
  side, a bank of town earth sloping down from the rim to a low stone retaining wall at its foot; `steps` wherever a
  street or path crosses the side, the same with a flight of four cobbled steps down its middle.
- `bank-<tile>-<variant>`, one set per land tile variant, lies along a land hex's side where its neighbour is water:
  that variant's own ground sloping gently down one height step to the water's edge, over about the outer half of the
  apothem. Its colour and pattern run on from the flat ground without a seam (the pattern is laid out in the ground's
  frame and projected from above, as on the flat), and it keeps the base tone, shading only where it turns well away
  from the light. Banks on neighbouring hexes meet along the side between them. Keep decor off it: props spotted with
  `tile.spots(n, { inset: 0.5 })` stand on the flat top.
- `shore` lies along a water hex's side where its neighbour is land: a ring of `water-shallow` with a wobbly inner
  edge, a patch or two of lapping `water-foam`, and an inked foam line along the waterline. Water sits a step below
  the land round it.

**Rendering** (without `render.smooth`; a smooth atlas has no ink but the faint dashed grid `map:demo` draws, and the
post-process inks it):
- Every 3D object gets the ink rim, `render.outline` px, except ground: a bank, and a shoreline's shallows and foam
  patches, have none, so they flow into the tile.
- The ground layer's rim, which is the hex border, is 1 px dashed (3 on, 2 off), as `MAP-STYLE.md` rule 1 and the
  palette notes ask. It is the ground's only ink: a path, a lawn or a square lying on it takes none.

## The object-ID atlas

With `render.smooth`, every frame also comes as object IDs, in `tiles-ids.png`, in exactly `tiles.png`'s layout: the
same rects in `tiles.json` frame the same pieces in both, and the app's `tiles.json` (`map:demo`) names it in
`ids.image`. The post-process inks wherever neighbouring art pixels hold different IDs, on the larger ID's side, which
finds the silhouettes a colour threshold misses (a tree in front of a tree of the same green). The encoding is
pixel-post's (`idColour` in `mobile/src/render/post.ts`): an ID is 24-bit RGB, and on the board it is the sprite's draw
position × 256 + the object's number in its piece, so IDs rise back to front.
- Each object's pixels are (255, 255, n), opaque, where n is its number in its piece from 1. There's no antialiasing
  and no blending: a pixel is opaque where its colour frame's alpha is 128 or more, and takes the object covering most
  of it.
- A tile's top-level parts but its ground (a house, a terrace, a tree, a hedge, a tuft) are numbered back to front: north
  to south by where they stand, then west to east. A prop sprite (a clump of tall grass, its blades and all), a bank
  and an edge piece's parts but its ground are object 1.
- The ground is clear: a tile's ground layer (the hex, its paths, lawns and squares), and an edge piece's ground (a
  terrace's earth, a shoreline's shallows and foam patches). So are the overlays, which aren't objects.

The app draws the ID layer as it draws the board, with the same sprites, order and transforms, and `drawIds`
(`mobile/src/map/draw.ts`) plans it entry for entry:
- a props layer or an edge piece comes from `tiles-ids.png`, sampled nearest (never linear: that blends two IDs into a
  third), tinted with Skia's atlas `colors` = idColour(p × 256 + 255) and `colorBlendMode` `modulate`, which gives
  p × 256 + n;
- a single object (a tall-grass clump, the player) comes from its own image tinted idColour(p × 256 + 1) with
  `dstIn` (the sprite is the source and the colour the destination, `SkCanvas::drawAtlas`), its alpha snapped;
- the fog comes from its own image drawn `dstOut`, clearing the IDs under it, so props hidden in the fog never ink
  through it; grounds, the glow and the dead-zone wash are left out.

p counts from 1 in draw order (behind, the grass behind, the player, the grass in front, front), and a run of edge
pieces (one hex's cliff sides and the steps stacked under them) shares one p, so a cliff inks only round its outline.
`MapBoard` records it as a picture for `PixelInk`'s `ids`: the board's part once per change in board pixels, the
camera's translate and zoom round it as the camera moves, and the grass again only once a clump's tip has moved half an
art pixel.
