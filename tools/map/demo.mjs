// The demo map pack (#16): the tile atlas plus the map's overlays, repacked for the app, and the demo area's board laid
// out from its real H3 cells. The app's board logic (mobile/src/map) lays it out and draws the preview, imported
// through Node's type stripping.
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gridDisk, latLngToCell, polygonToCellsExperimental, POLYGON_TO_CELLS_FLAGS } from "h3-js";
import { drawBoard } from "../../mobile/src/map/draw.ts";
import { layoutBoard } from "../../mobile/src/map/layout.ts";
import { hexPaths, mainWays, streetCrossings, streetMask } from "../../mobile/src/map/fog.ts";
import { grassField } from "../../mobile/src/map/grass.ts";
import { houseCounts, pathPlan, townPlan } from "../../mobile/src/map/plan.ts";
import { encodePng, encodeRgbaPng, hexBytes } from "../creatures/png.mjs";
import { hashString, seededRandom } from "../creatures/seed.mjs";
import { screenAxes } from "../creatures/sprites.mjs";
import { renderAtlas } from "./atlas.mjs";
import { SIDES, side } from "./hex.mjs";
import { buildTile, loadTiles } from "./tile.mjs";

/** The demo area (design/map/DEMO-AREA.md): its terrain and cover packs, its height steps and the landmarks it shows. */
const DEMO = {
  name: "Demo area: Weston Park → the Diamond → Sheffield Cathedral",
  terrain: "fixtures/terrain/sample.v1.json",
  // Each hex's ground cover from OpenStreetMap (pipeline/map-cover.mjs), which picks its tile.
  cover: "fixtures/cover/demo.v1.json",
  // The simulated walk, whose hexes a path joins up from Weston Park to the Diamond.
  walk: "fixtures/tracks/demo-walk.json",
  // The real streets from OpenStreetMap (pipeline/map-streets.mjs), which show through the fog of war (#312).
  streets: "fixtures/streets/demo.v1.json",
  // DEMO-AREA.md → Terrain per place: 25 m terraces.
  terrace: 25,
  // Sheffield Cathedral, a listed church.
  landmarks: ["8919420c973ffff"],
  // The Diamond (the University of Sheffield's), where the walk ends: its hex shows the building.
  diamond: "8919420cbb7ffff",
  // The heart of the board (DEMO-AREA.md's first bbox, the walk's 43 cells and round them): only its hexes get pieces
  // of their own (real streets, swaying trees). The rest of the bigger board (#399) is drawn from the shared variants,
  // its real streets in the fog only, so the atlas stays within the memory budget after the AR out-of-memory (#365).
  heart: [53.37967, -1.49498, 53.38516, -1.46667],
  // The demo walk ends in the Diamond's hex, which the preview highlights.
  diamond: "8919420cbb7ffff",
};

// In pixels of a 128 px hex, scaled with the hex: the fog's hatched edge, strokes BAND deep, one in every HATCH; the
// highlight's bright rim; and the hex grid's dashes, DASH on and GAP off, WEIGHT wide.
const [BAND, HATCH, RIM, DASH, GAP, WEIGHT] = [6, 4, 3, 3, 2, 1];
// A dead zone's hatching, HATCH_WIDTH wide every HATCH_EVERY, at HATCH_ALPHA. In pixels of a 128 px hex, scaled with
// the hex.
const [HATCH_EVERY, HATCH_WIDTH, HATCH_ALPHA] = [6, 1.5, 150];
// Tall grass grows on these terrains, from these prop modules (design/map/props).
const GRASSY = ["grass", "moor"];
const PROPS = "design/map/props";

/**
 * Calls `visit(i, distances, u, v)` for each pixel `i` of a frame of the atlas, with its distance in screen pixels
 * inside each side of the hex (in SIDES order, negative outside) and its place on the ground in pixels from the hex
 * centre.
 */
function eachPixel({ json, radius, squash }, visit) {
  const [width, height] = json.frame;
  const [ax, ay] = json.anchor;
  const apothem = (radius * Math.sqrt(3)) / 2;
  const normals = SIDES.map((_, k) => side(k, radius).normal);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [u, v] = [x + 0.5 - ax, (y + 0.5 - ay) / squash];
      visit(y * width + x, normals.map((n) => (apothem - (u * n.x + v * n.z)) / Math.hypot(n.x, n.z / squash)), u, v);
    }
  }
}

/** A frame painted by `paint(distances, u, v)` (see eachPixel), which returns [r, g, b, a] or nothing per pixel. */
function frame(hex, paint) {
  const pixels = new Uint8Array(hex.json.frame[0] * hex.json.frame[1] * 4);
  eachPixel(hex, (i, distances, u, v) => {
    const colour = paint(distances, u, v);
    if (colour) pixels.set(colour, i * 4);
  });
  return pixels;
}

// The hex grid's opacity: it lies faint over the board.
const BORDER = 115;

/**
 * The faint dashed hex grid (MAP-STYLE.md rule 1), drawn on every ground frame just outside its hex, and broken where a
 * piece's street or path crosses a side, so the grid lies over a continuous town rather than round it. The smooth
 * frames take no ink of their own (#241): this is the grid, not an outline. `pieces` are renderAtlas's, each with its
 * `streets`.
 */
function drawGrid({ json, frames }, map, pieces, variants) {
  const ink = hexBytes(map.ink);
  const hex = { json, radius: json.hex.width / 2, squash: -screenAxes(map.render.elevation).up.z };
  const k = json.hex.width / 128;
  const next = { ...variants };
  const crossings = new Map(pieces.map(({ tile, streets }) => [`${tile}:${next[tile]++}`, streets]));
  for (const [tile, list] of Object.entries(frames.ground)) {
    list.forEach((pixels, variant) => {
      const streets = crossings.get(`${tile}:${variant}`) ?? [];
      eachPixel(hex, (i, d, u, v) => {
        const nearest = Math.min(...d);
        if (nearest >= 0 || nearest < -WEIGHT * k || pixels[i * 4 + 3]) return;
        const side = d.indexOf(nearest);
        const along = u * Math.cos((side * Math.PI) / 3) + v * Math.sin((side * Math.PI) / 3);
        if (((Math.floor(along + 1000 * (DASH + GAP) * k) % ((DASH + GAP) * k)) + (DASH + GAP) * k) % ((DASH + GAP) * k) >= DASH * k) return;
        if (streets.some(({ side: s, width }) => SIDES.indexOf(s) === side && Math.abs(along) <= (width * json.pixelsPerMetre) / 2 + 2 * k)) return;
        pixels.set([...ink, BORDER], i * 4);
      });
    });
  }
}

/**
 * The overlays (MAP-STYLE.md rules 7 and 8), in the atlas frame:
 * - `fog`: a parchment hex with a few large, lighter patches, and a plain one for the fog filling down below a raised
 *   hex. Both reach a pixel past the hex, so fogged neighbours meet without a seam;
 * - `fog-edge`: one per side, diagonal ink hatching just inside it, where the fog meets revealed land;
 * - `highlight`: the player's hex, a warm yellow glow at the ramp's opacity with a bright rim;
 * - `deadzone`: a dead-zone hex, faint hatching, on the ground under the props; the app's "No signal" bubble says what
 *   it is. A hint hex has no overlay: the app's fireflies and its "Uncharted?" bubble show it.
 */
function renderOverlays(json, map) {
  const { fog, highlight } = map.ramps;
  const opaque = (hex, alpha = 255) => [...hexBytes(hex), alpha];
  const hex = { json, radius: json.hex.width / 2, squash: -screenAxes(map.render.elevation).up.z };
  const k = json.hex.width / 128;
  const random = seededRandom(hashString(`${map.seed}:fog`));
  const patches = Array.from({ length: 4 }, () => {
    const [angle, out] = [random() * 2 * Math.PI, random() * 0.45 * hex.radius];
    return { u: Math.cos(angle) * out, v: Math.sin(angle) * out, r: (0.16 + random() * 0.08) * hex.radius };
  });
  const fogFrame = (patched) =>
    frame(hex, (d, u, v) => {
      if (Math.min(...d) < -1) return null;
      return opaque(patched && patches.some((p) => Math.hypot(u - p.u, v - p.v) < p.r) ? fog.light : fog.base);
    });
  // The hatching is fog shade, not ink: the app's post-process inks what stands out (#241).
  const edges = SIDES.map((_, n) =>
    frame(hex, (d, u, v) => (Math.min(...d) >= 0 && d[n] < BAND * k && Math.floor((u + v) / k) % HATCH === 0 ? opaque(fog.shade) : null)),
  );
  const glow = frame(hex, (d) => {
    const inside = Math.min(...d);
    if (inside < 0) return null;
    return inside < RIM * k ? opaque(highlight.light, 230) : opaque(highlight.base, Math.round((highlight.alpha ?? 1) * 255));
  });
  // Dead zones (#62), as the approved mockup has them (design/screens/map-offline.png): no fill, so the one accent stays
  // the player's hex; faint hatching in its ramp's shade over the whole hex, never a point (MAP-STYLE rule 7).
  const { deadzone } = map.ramps;
  const hatched = frame(hex, (d, u, v) => {
    if (Math.min(...d) < 0) return null;
    const period = HATCH_EVERY * k;
    return ((((u - v) % period) + period) % period) < HATCH_WIDTH * k ? opaque(deadzone.shade, HATCH_ALPHA) : null;
  });
  return { fog: [fogFrame(true), fogFrame(false)], "fog-edge": edges, highlight: [glow], deadzone: [hatched] };
}

/**
 * The atlas repacked for the app with the overlays, holding only the frames the board draws (`used`: `<tile>:<variant>`
 * for grounds and props, and edge styles), in a near-square grid of frames, so neither side of the image outgrows a
 * phone's largest texture: `json` (tiles.json, with `overlays`, `sprites`, the map's `background` and, for a smooth
 * map, `ids`), `png` and its RGBA `sheet`, and for a smooth map `idsPng`, the object-ID atlas in the same layout.
 */
function packAtlas({ json, frames, ids: objectIds }, overlays, background, used) {
  const groups = { ground: frames.ground, props: frames.props, edges: frames.edges, overlays, sprites: frames.sprites };
  // The overlays aren't objects: clear in the ID atlas.
  const clear = Object.fromEntries(Object.entries(overlays).map(([id, list]) => [id, list.map((pixels) => new Uint8Array(pixels.length))]));
  const idGroups = objectIds && { ...objectIds.frames, overlays: clear };
  // Only what the board draws: its hexes' grounds and props, its edge styles, the overlays and the sprites.
  const wanted = (group, id, i) => (group === "ground" || group === "props" ? used.has(`${id}:${i}`) : group === "edges" ? used.has(id) : true);
  const pieces = Object.entries(groups).flatMap(([group, ids]) =>
    Object.entries(ids).flatMap(([id, list]) => list.flatMap((pixels, i) => (wanted(group, id, i) ? [{ group, id, i, pixels }] : []))),
  );
  const [w, h] = json.frame;
  const columns = Math.ceil(Math.sqrt((pieces.length * h) / w));
  const [width, height] = [columns * w, Math.ceil(pieces.length / columns) * h];
  const [sheet, idSheet] = [new Uint8Array(width * height * 4), idGroups && new Uint8Array(width * height * 4)];
  const layout = Object.fromEntries(Object.keys(groups).map((group) => [group, {}]));
  const blit = (into, pixels, rect) => {
    for (let line = 0; line < h; line++) into.set(pixels.subarray(line * w * 4, (line + 1) * w * 4), ((rect.y + line) * width + rect.x) * 4);
  };
  pieces.forEach(({ group, id, i, pixels }, n) => {
    const rect = { x: (n % columns) * w, y: Math.floor(n / columns) * h, w, h };
    blit(sheet, pixels, rect);
    if (idSheet) blit(idSheet, idGroups[group][id][i], rect);
    (layout[group][id] ??= [])[i] = rect;
  });
  const packed = { ...json, background, tiles: {}, layers: { ground: layout.ground, props: layout.props }, edges: layout.edges, overlays: layout.overlays, sprites: layout.sprites };
  if (idSheet) packed.ids = { image: "tiles-ids.png" };
  return { json: packed, png: encodeRgbaPng(width, height, sheet), idsPng: idSheet && encodeRgbaPng(width, height, idSheet), sheet: { width, rgba: sheet } };
}

/** The board drawn the way the app draws it, on the map's background: `view` as drawBoard takes it. */
function drawPreview(board, { json, sheet }, view) {
  const [width, height] = board.size;
  const rgb = new Uint8Array(width * height * 3);
  const fill = hexBytes(json.background);
  for (let i = 0; i < width * height; i++) rgb.set(fill, i * 3);
  const { behind, front, grass } = drawBoard(board, json, view);
  const clumps = [...grass.behind, ...grass.front].map(({ x, y, variant }) => ({ rect: json.sprites["tall-grass"][variant], x: Math.round(x) - json.anchor[0], y: Math.round(y) - json.anchor[1] }));
  for (const { rect, x, y } of [...behind, ...clumps, ...front]) {
    for (let row = 0; row < rect.h; row++) {
      for (let column = 0; column < rect.w; column++) {
        const [tx, ty] = [x + column, y + row];
        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
        const from = ((rect.y + row) * sheet.width + rect.x + column) * 4;
        const alpha = sheet.rgba[from + 3] / 255;
        if (!alpha) continue;
        const to = (ty * width + tx) * 3;
        for (let c = 0; c < 3; c++) rgb[to + c] = Math.round(sheet.rgba[from + c] * alpha + rgb[to + c] * (1 - alpha));
      }
    }
  }
  return encodePng(width, height, rgb);
}

// Lays a board out for its tiles and neighbours only, before the atlas (and so its frame) exists.
const LATTICE = { frame: [0, 0], anchor: [0, 0], board: { column: 1, row: 1, rise: 0 } };

// The outer town's shared pieces (#399): their kinds (a town tile's `kinds`, as tileKind picks them) and street width.
const GENERIC_KINDS = ["dense", "mid", "mid", "sparse", "sparse", "street", "mid", "sparse", "dense", "square"];
const GENERIC_STREET = 0.016;

/** GENERIC_KINDS planned with townPlan, each with seeded streets in at two to four of its sides' midpoints. */
function genericTown(radius, seed) {
  const random = seededRandom(hashString(`${seed}:generic-town`));
  return GENERIC_KINDS.map((kind, k) => {
    const sides = SIDES.filter(() => random() < 0.5);
    const streets = (sides.length >= 2 ? sides : ["n", "s"]).slice(0, 4).map((side) => ({ side, width: GENERIC_STREET }));
    const houses = { dense: 8, mid: 5, street: 6, sparse: 3, square: 5 }[kind];
    const plan = townPlan({ h3: `generic-${k}`, kind, church: false, houses, streets, green: kind === "sparse" ? 0.3 : 0.12, town: [...SIDES] }, radius, seed);
    return { h3: `generic-${k}`, tile: "town", plan, streets, kind };
  });
}

/**
 * The outer town hexes' variants (#399): each takes a shared piece of its own kind (`generic`, { variant, kind } each),
 * seeded per hex, and never the same as a neighbour's.
 */
function outerTown(lattice, town, generic, seed) {
  const chosen = {};
  for (const hex of lattice.hexes) {
    if (hex.terrain !== "town" || HEART.has(hex.h3)) continue;
    const kind = town.kinds?.[hex.variant];
    const fitting = generic.filter((piece) => piece.kind === kind);
    const pool = fitting.length ? fitting : generic;
    const taken = new Set(Object.values(hex.neighbours).map((h3) => chosen[h3]));
    const start = hashString(`${seed}:outer:${hex.h3}`) % pool.length;
    const pick = [...pool.slice(start), ...pool.slice(0, start), ...generic].find((piece) => !taken.has(piece.variant));
    chosen[hex.h3] = pick.variant;
  }
  return chosen;
}

/** The cells overlapping DEMO.heart, and round them. */
const HEART = (() => {
  const [s, w, n, e] = DEMO.heart;
  const overlapping = polygonToCellsExperimental([[s, w], [s, e], [n, e], [n, w], [s, w]], 9, POLYGON_TO_CELLS_FLAGS.containmentOverlapping);
  return new Set(overlapping.flatMap((cell) => gridDisk(cell, 1)));
})();

// Land tiles that lay their plan's paths (tile.paths), and how far above their ground they lay them (metres).
const PATH_LIFT = { town: 0.0055, grass: 0.014, woodland: 0.014, field: 0.014, moor: 0.018 };

/** How far the Diamond's building reaches from its spot, and how far its spot may be from the hex's centre (metres). */
const [DIAMOND_REACH, DIAMOND_ROAM] = [0.19, 0.07];

/**
 * `plan` with the Diamond's building: at the spot near the hex's centre furthest from its real streets, facing the
 * camera, with the houses, trees, bushes, hedges and lawns on its footprint left out.
 */
function withDiamond(plan) {
  const fromSegment = ([x, z], [ax, az], [bx, bz]) => {
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - t * dx, z - az - t * dz);
  };
  const offStreet = (p) => Math.min(Infinity, ...(plan.paths ?? []).flatMap(({ points, width }) => points.slice(1).map((b, k) => fromSegment(p, points[k], b) - width / 2)));
  let best = [0, 0];
  for (let x = -DIAMOND_ROAM; x <= DIAMOND_ROAM + 1e-9; x += 0.01) {
    for (let z = -DIAMOND_ROAM; z <= DIAMOND_ROAM + 1e-9; z += 0.01) {
      const score = offStreet([x, z]) - 0.2 * Math.hypot(x, z);
      if (score > offStreet(best) - 0.2 * Math.hypot(...best)) best = [x, z];
    }
  }
  const clear = ({ at, from }) => Math.hypot(...(at ?? from).map((v, i) => v - best[i])) >= DIAMOND_REACH;
  const keep = (list) => (list ?? []).filter(clear);
  return { ...plan, diamond: { at: best, turn: 0.12 }, houses: keep(plan.houses), trees: keep(plan.trees), bushes: keep(plan.bushes), hedges: keep(plan.hedges), lawns: keep(plan.lawns) };
}

/**
 * A piece of its own for each town hex, and for each other land hex a real street runs through or the walk crosses:
 * its layout (plan.ts) from its kind, its rank in building cover, its green space and its real streets (#332: the named
 * ways and the long footpaths, `paths`, a map of each hex's in its own metres). A walk hex with none takes a path of
 * its own. Returns the pieces.
 */
function boardPieces(lattice, cover, route, town, radius, seed, paths) {
  const hexes = lattice.hexes.filter((hex) => hex.terrain === "town" && HEART.has(hex.h3));
  const townCells = new Set(hexes.map((hex) => hex.h3));
  const covers = new Map(cover.map((hex) => [hex.h3, hex]));
  const counts = houseCounts(hexes.map((hex) => covers.get(hex.h3).buildings));
  const planned = hexes.map((hex, n) => {
    const plan = townPlan(
      {
        h3: hex.h3,
        kind: town.kinds?.[hex.variant],
        church: hex.variant === town.landmarks?.church,
        houses: counts[n],
        streets: [],
        green: covers.get(hex.h3).green,
        town: Object.entries(hex.neighbours).filter(([, h3]) => townCells.has(h3)).map(([side]) => side),
        paths: paths.get(hex.h3) ?? [],
      },
      radius,
      seed,
    );
    return { h3: hex.h3, tile: "town", plan: hex.h3 === DEMO.diamond ? withDiamond(plan) : plan, streets: [] };
  });
  const land = lattice.hexes
    .filter((hex) => HEART.has(hex.h3) && !townCells.has(hex.h3) && hex.terrain in PATH_LIFT && (paths.has(hex.h3) || route.includes(hex.h3)))
    .map((hex) => ({ h3: hex.h3, tile: hex.terrain, plan: paths.has(hex.h3) ? { paths: paths.get(hex.h3) } : pathPlan(hex.h3, [], radius, seed), streets: [] }));
  return [...planned, ...land];
}

/**
 * The app's map pack, by file name, from the style and tile modules (`load()` in cli.mjs) and the repository at
 * `root`, and the atlas's palette `problems`:
 * - `tiles.png` and `tiles.json`: the atlas with the overlays, and a piece of its own for each town hex and each hex
 *   on the walk;
 * - `tiles-ids.png`, for a smooth map: its object IDs, in the same layout (design/map/README.md → The object-ID atlas);
 * - `streets.png`: the real streets' coverage as alpha, over the board at an art pixel a pixel, for the fog of
 *   war (#312; `tiles.json` → `streets`);
 * - `demo-board.json`: the demo area's board;
 * - `demo-board.png`: that board fully revealed, with the Diamond glowing, for review.
 */
export async function demoPack({ style, tiles }, root) {
  const [pack, cover, walk] = [DEMO.terrain, DEMO.cover, DEMO.walk].map((file) => JSON.parse(readFileSync(path.join(root, file), "utf8")));
  const route = walk.map(({ lat, lng }) => latLngToCell(lat, lng, 9)).filter((cell, i, cells) => cell !== cells[i - 1]);
  const info = Object.fromEntries(tiles.map(({ meta }) => [meta.id, meta]));
  const { seed, render } = style.map;
  const options = { name: DEMO.name, tiles: info, terrace: DEMO.terrace, landmarks: DEMO.landmarks, seed, cover };
  const radius = render.hexWidth / 2 / render.pixelsPerMetre;
  // The real streets, laid into each hex on a board with the atlas's pitches (they don't depend on the pieces).
  const ways = JSON.parse(readFileSync(path.join(root, DEMO.streets), "utf8")).ways;
  const { up } = screenAxes(render.elevation);
  const ppm = render.pixelsPerMetre;
  const pitches = { frame: [0, 0], anchor: [0, 0], board: { column: 1.5 * radius * ppm, row: Math.sqrt(3) * radius * ppm * -up.z, rise: render.step * up.y * ppm } };
  const shape = { radius: render.hexWidth / 2, squash: -up.z };
  const shown = mainWays(ways);
  // An art pixel in board px (post.ts: 128 art px a hex). The fog's masks are drawn at a pixel an art pixel.
  const artPixel = render.hexWidth / 128;
  const draft = { board: layoutBoard(pack, pitches, options), shape, pixelsPerMetre: ppm, artPixel };
  const lattice = layoutBoard(pack, LATTICE, options);
  const pieces = boardPieces(lattice, cover, route, info.town, radius, seed, hexPaths(draft, shown));
  // The rest of the board's town (#399): a few shared pieces planned as the heart's are (its clusters, house forms and
  // roofs), with generic streets in at their sides' midpoints, so revealing past the heart looks like the same town.
  const generic = genericTown(radius, seed);
  const heartPieces = pieces.length;
  pieces.push(...generic);
  // Trees that sway (#403): a town hex's trees with no house just in front of them come out of its piece, to be drawn on
  // their own after it; the rest stay in it, so none is drawn over a house.
  const loose = new Map();
  for (const piece of pieces.slice(0, heartPieces).filter(({ tile }) => tile === "town")) {
    const free = ({ at }) => !piece.plan.houses.some((house) => house.at[1] > at[1] && house.at[1] - at[1] < 0.09 && Math.abs(house.at[0] - at[0]) < 0.05);
    loose.set(piece.h3, piece.plan.trees.filter(free));
    piece.plan.trees = piece.plan.trees.filter((tree) => !free(tree));
  }
  const props = await loadTiles(path.join(root, PROPS), seed);
  const sprites = [];
  for (const prop of props) {
    const built = [];
    for (let variant = 0; variant < prop.meta.variants; variant++) built.push(await buildTile(prop, variant, style.kitStyle, radius));
    sprites.push({ id: prop.meta.id, pieces: built });
  }
  const rendered = await renderAtlas(tiles, style, pieces, sprites);
  // Each piece is its tile's next variant, in order.
  const variants = Object.fromEntries(tiles.map(({ meta }) => [meta.id, meta.variants]));
  drawGrid(rendered, style.map, pieces, variants);
  const next = { ...variants };
  const own = Object.fromEntries(pieces.map(({ h3, tile }) => [h3, next[tile]++]));
  Object.assign(own, outerTown(lattice, info.town, generic.map(({ h3, kind }) => ({ variant: own[h3], kind })), seed));
  // Terrace steps wherever a shown street crosses a hex's side.
  const board = layoutBoard(pack, rendered.json, { ...options, pieces: own, streets: streetCrossings(draft, shown) });
  const { REFERENCE } = await import(pathToFileURL(path.join(root, PROPS, "tree.mjs")).href);
  const treeVariants = props.find(({ meta }) => meta.id === "tree").meta.variants;
  const cells = new Map(board.hexes.map((hex) => [hex.h3, hex]));
  const random = seededRandom(hashString(`${seed}:trees`));
  const tenth = (value) => Math.round(value * 10) / 10;
  board.plants = [...loose]
    .flatMap(([h3, list]) => {
      const hex = cells.get(h3);
      return list.map(({ at, size }) => {
        const down = at[1] * ppm * -up.z;
        return { h3, x: tenth(hex.x + at[0] * ppm), y: tenth(hex.y + down), base: tenth(hex.base + down), variant: Math.floor(random() * treeVariants), scale: Math.round((size / REFERENCE) * 100) / 100, phase: Math.round(random() * 2 * Math.PI * 100) / 100 };
      });
    })
    .sort((a, b) => a.base - b.base || a.x - b.x);
  board.grass = grassField(board, {
    radius,
    pixelsPerMetre: render.pixelsPerMetre,
    squash: -screenAxes(render.elevation).up.z,
    variants: props.find(({ meta }) => meta.id === "tall-grass").meta.variants,
    seed,
    terrains: GRASSY,
    paths: Object.fromEntries(pieces.map(({ h3, plan }) => [h3, plan.paths])),
  });
  const used = new Set(board.hexes.flatMap((hex) => [`${hex.terrain}:${hex.variant}`, ...hex.edges.map((edge) => edge.style)]));
  const packed = packAtlas(rendered, renderOverlays(rendered.json, style.map), render.background, used);
  // The fog shows every way, each raised as its hex's tile lays its paths, so a street lines up when the hex is revealed.
  const pieced = new Set(pieces.map(({ h3 }) => h3));
  const roads = streetMask(board, shape, ways, artPixel, (hex) => (pieced.has(hex.h3) ? (PATH_LIFT[hex.terrain] ?? 0) * up.y * ppm : 0), artPixel);
  const streetPixels = new Uint8Array(roads.width * roads.height * 4);
  roads.data.forEach((cover, i) => (streetPixels[i * 4 + 3] = cover));
  packed.json.streets = { image: "streets.png", scale: artPixel };
  const everything = { revealed: new Set(board.hexes.map((hex) => hex.h3)), current: DEMO.diamond };
  return {
    board,
    problems: rendered.problems,
    files: {
      "tiles.png": packed.png,
      "tiles.json": `${JSON.stringify(packed.json, null, 2)}\n`,
      ...(packed.idsPng ? { "tiles-ids.png": packed.idsPng } : {}),
      "streets.png": encodeRgbaPng(roads.width, roads.height, streetPixels),
      "demo-board.json": `${JSON.stringify(board, null, 2)}\n`,
      "demo-board.png": drawPreview(board, packed, everything),
    },
  };
}
