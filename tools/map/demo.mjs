// The demo map pack (#16): the tile atlas plus the map's overlays, repacked for the app, and the demo area's board laid
// out from its real H3 cells. The app's board logic (mobile/src/map) lays it out and draws the preview, imported
// through Node's type stripping.
import { readFileSync } from "node:fs";
import path from "node:path";
import { latLngToCell } from "h3-js";
import { drawBoard } from "../../mobile/src/map/draw.ts";
import { layoutBoard } from "../../mobile/src/map/layout.ts";
import { houseCounts, pathPlan, streetSides, townPlan } from "../../mobile/src/map/plan.ts";
import { encodePng, encodeRgbaPng, hexBytes } from "../creatures/png.mjs";
import { hashString, seededRandom } from "../creatures/seed.mjs";
import { screenAxes } from "../creatures/sprites.mjs";
import { renderAtlas } from "./atlas.mjs";
import { SIDES, side } from "./hex.mjs";

/** The demo area (design/map/DEMO-AREA.md): its terrain and cover packs, its height steps and the landmarks it shows. */
const DEMO = {
  name: "Demo area: Weston Park → the Diamond → Sheffield Cathedral",
  terrain: "fixtures/terrain/sample.v1.json",
  // Each hex's ground cover from OpenStreetMap (pipeline/map-cover.mjs), which picks its tile.
  cover: "fixtures/cover/demo.v1.json",
  // The simulated walk, whose hexes a path joins up from Weston Park to the Diamond.
  walk: "fixtures/tracks/demo-walk.json",
  // DEMO-AREA.md → Terrain per place: 25 m terraces.
  terrace: 25,
  // Sheffield Cathedral, a listed church.
  landmarks: ["8919420c973ffff"],
  // The demo walk ends in the Diamond's hex, which the preview highlights.
  diamond: "8919420cbb7ffff",
};

// The fog's hatched edge: diagonal ink strokes this many pixels deep, one in every HATCH pixels.
const [BAND, HATCH] = [6, 4];
// The highlight's bright rim, in pixels.
const RIM = 3;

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

// The dashed hex border's opacity: the grid lies faint over the board.
const BORDER = 115;

/**
 * Every ground frame's dashed border made faint, and broken where a piece's street or path crosses its side, so the
 * grid lies over a continuous town rather than round it. `pieces` are renderAtlas's, each with its `streets`.
 */
function softenBorders({ json, frames }, map, pieces, variants) {
  const ink = hexBytes(map.ink);
  const hex = { json, radius: json.hex.width / 2, squash: -screenAxes(map.render.elevation).up.z };
  const next = { ...variants };
  const crossings = new Map(pieces.map(({ tile, streets }) => [`${tile}:${next[tile]++}`, streets]));
  for (const [tile, list] of Object.entries(frames.ground)) {
    list.forEach((pixels, variant) => {
      const streets = crossings.get(`${tile}:${variant}`) ?? [];
      eachPixel(hex, (i, d, u, v) => {
        if (!pixels[i * 4 + 3] || ink.some((c, n) => pixels[i * 4 + n] !== c)) return;
        const k = d.indexOf(Math.min(...d));
        if (d[k] > 1.5) return;
        const along = u * Math.cos((k * Math.PI) / 3) + v * Math.sin((k * Math.PI) / 3);
        const crossed = streets.some(({ side: s, width }) => SIDES.indexOf(s) === k && Math.abs(along) <= (width * json.pixelsPerMetre) / 2 + 1.5);
        pixels[i * 4 + 3] = crossed ? 0 : BORDER;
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
 * - `hint` and `deadzone`: a hint hex and a dead-zone hex, washed over faintly.
 */
function renderOverlays(json, map) {
  const { fog, highlight } = map.ramps;
  const opaque = (hex, alpha = 255) => [...hexBytes(hex), alpha];
  const hex = { json, radius: json.hex.width / 2, squash: -screenAxes(map.render.elevation).up.z };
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
  const edges = SIDES.map((_, k) =>
    frame(hex, (d, u, v) => (Math.min(...d) >= 0 && d[k] < BAND && Math.round(u + v) % HATCH === 0 ? opaque(map.ink) : null)),
  );
  const glow = frame(hex, (d) => {
    const inside = Math.min(...d);
    if (inside < 0) return null;
    return inside < RIM ? opaque(highlight.light, 230) : opaque(highlight.base, Math.round((highlight.alpha ?? 1) * 255));
  });
  // Hints and dead zones (#62): a faint wash at the ramp's opacity, with what tells them apart opaque on top, as the
  // palette notes ask (a violet or indigo wash alone goes grey over olive): a hint's rim and sparkles, a dead zone's
  // hatching. Each covers the whole hex, never a point (MAP-STYLE rule 7).
  const { hint, deadzone } = map.ramps;
  const wash = (ramp) => opaque(ramp.base, Math.round((ramp.alpha ?? 1) * 255));
  const sparkles = [[-0.35, -0.1], [0.3, -0.2], [0.05, 0.3]].map(([u, v]) => [u * hex.radius, v * hex.radius * 0.8]);
  const hintFrame = frame(hex, (d, u, v) => {
    const inside = Math.min(...d);
    if (inside < 0) return null;
    if (inside < 2) return opaque(hint.light);
    const star = sparkles.some(([su, sv]) => (Math.abs(u - su) < 1 && Math.abs(v - sv) < 6) || (Math.abs(v - sv) < 1.5 && Math.abs(u - su) < 4));
    return star ? opaque(hint.light) : wash(hint);
  });
  const deadFrame = frame(hex, (d, u, v) => {
    if (Math.min(...d) < 0) return null;
    return Math.round(u - v) % 7 === 0 ? opaque(deadzone.shade) : wash(deadzone);
  });
  return { fog: [fogFrame(true), fogFrame(false)], "fog-edge": edges, highlight: [glow], hint: [hintFrame], deadzone: [deadFrame] };
}

/**
 * The atlas repacked with the overlays in a near-square grid of frames, so neither side of the image outgrows a phone's
 * largest texture: `json` (tiles.json, with `overlays` and the map's `background`), `png` and its RGBA `sheet`.
 */
function packAtlas({ json, frames }, overlays, background) {
  const groups = { tiles: frames.tiles, ground: frames.ground, props: frames.props, edges: frames.edges, overlays };
  const pieces = Object.entries(groups).flatMap(([group, ids]) =>
    Object.entries(ids).flatMap(([id, list]) => list.map((pixels, i) => ({ group, id, i, pixels }))),
  );
  const [w, h] = json.frame;
  const columns = Math.ceil(Math.sqrt((pieces.length * h) / w));
  const [width, height] = [columns * w, Math.ceil(pieces.length / columns) * h];
  const sheet = new Uint8Array(width * height * 4);
  const layout = Object.fromEntries(Object.keys(groups).map((group) => [group, {}]));
  pieces.forEach(({ group, id, i, pixels }, n) => {
    const rect = { x: (n % columns) * w, y: Math.floor(n / columns) * h, w, h };
    for (let line = 0; line < h; line++) sheet.set(pixels.subarray(line * w * 4, (line + 1) * w * 4), ((rect.y + line) * width + rect.x) * 4);
    (layout[group][id] ??= [])[i] = rect;
  });
  const packed = { ...json, background, tiles: layout.tiles, layers: { ground: layout.ground, props: layout.props }, edges: layout.edges, overlays: layout.overlays };
  return { json: packed, png: encodeRgbaPng(width, height, sheet), sheet: { width, rgba: sheet } };
}

/** The board drawn the way the app draws it, on the map's background: `view` as drawBoard takes it. */
function drawPreview(board, { json, sheet }, view) {
  const [width, height] = board.size;
  const rgb = new Uint8Array(width * height * 3);
  const fill = hexBytes(json.background);
  for (let i = 0; i < width * height; i++) rgb.set(fill, i * 3);
  const { behind, front } = drawBoard(board, json, view);
  for (const { rect, x, y } of [...behind, ...front]) {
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

/**
 * A piece of its own for each town hex, and for each other hex on the walk: its layout (plan.ts) from its kind, its
 * rank in building cover, the streets it shares with the town round it and the walk, and its green space. Returns the
 * pieces and every hex's street sides.
 */
function boardPieces(lattice, cover, route, town, radius, seed) {
  const hexes = lattice.hexes.filter((hex) => hex.terrain === "town");
  const townCells = new Set(hexes.map((hex) => hex.h3));
  const covers = new Map(cover.map((hex) => [hex.h3, hex]));
  const counts = houseCounts(hexes.map((hex) => covers.get(hex.h3).buildings));
  const streets = streetSides(lattice.hexes, new Map(cover.map((hex) => [hex.h3, hex.streets])), seed, route);
  const planned = hexes.map((hex, n) => {
    const plan = townPlan(
      {
        h3: hex.h3,
        kind: town.kinds?.[hex.variant],
        church: hex.variant === town.landmarks?.church,
        houses: counts[n],
        streets: streets.get(hex.h3) ?? [],
        green: covers.get(hex.h3).green,
        town: Object.entries(hex.neighbours).filter(([, h3]) => townCells.has(h3)).map(([side]) => side),
      },
      radius,
      seed,
    );
    return { h3: hex.h3, tile: "town", plan, streets: streets.get(hex.h3) ?? [] };
  });
  const walked = lattice.hexes
    .filter((hex) => route.includes(hex.h3) && !townCells.has(hex.h3))
    .map((hex) => ({ h3: hex.h3, tile: hex.terrain, plan: pathPlan(hex.h3, streets.get(hex.h3) ?? [], radius, seed), streets: streets.get(hex.h3) ?? [] }));
  return { pieces: [...planned, ...walked], streets };
}

/**
 * The app's map pack, by file name, from the style and tile modules (`load()` in cli.mjs) and the repository at
 * `root`, and the atlas's palette `problems`:
 * - `tiles.png` and `tiles.json`: the atlas with the overlays, and a piece of its own for each town hex and each hex
 *   on the walk;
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
  const { pieces, streets } = boardPieces(layoutBoard(pack, LATTICE, options), cover, route, info.town, radius, seed);
  const rendered = await renderAtlas(tiles, style, pieces);
  // Each piece is its tile's next variant, in order.
  const variants = Object.fromEntries(tiles.map(({ meta }) => [meta.id, meta.variants]));
  softenBorders(rendered, style.map, pieces, variants);
  const packed = packAtlas(rendered, renderOverlays(rendered.json, style.map), render.background);
  const next = { ...variants };
  const own = Object.fromEntries(pieces.map(({ h3, tile }) => [h3, next[tile]++]));
  const sides = new Map([...streets].map(([h3, list]) => [h3, list.map(({ side }) => side)]));
  const board = layoutBoard(pack, packed.json, { ...options, pieces: own, streets: sides });
  const everything = { revealed: new Set(board.hexes.map((hex) => hex.h3)), current: DEMO.diamond };
  return {
    board,
    problems: rendered.problems,
    files: {
      "tiles.png": packed.png,
      "tiles.json": `${JSON.stringify(packed.json, null, 2)}\n`,
      "demo-board.json": `${JSON.stringify(board, null, 2)}\n`,
      "demo-board.png": drawPreview(board, packed, everything),
    },
  };
}
