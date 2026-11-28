// The tile atlas (#99): every tile type and variant and every edge piece, rendered as pixel art in one shared frame.
import * as THREE from "three";
import { toGlb } from "../creatures/export.mjs";
import { paletteProblems } from "../creatures/inspect.mjs";
import { readModel } from "../creatures/model.mjs";
import { encodeRgbaPng } from "../creatures/png.mjs";
import { renderSprite } from "../creatures/render.mjs";
import { addToExtent, emptyExtent, screenAxes, spriteCamera } from "../creatures/sprites.mjs";
import { buildEdge, EDGE_STYLES } from "./edges.mjs";
import { SIDES, outside, side } from "./hex.mjs";
import { buildTile } from "./tile.mjs";

// The hex border, as map-style.json's notes ask: one pixel of ink, in dashes of 3 with gaps of 2, at tile scale.
const [DASH, GAP] = [3, 2];

/**
 * Where the silhouette rim of a tile's ground (its hex border) is drawn. A rim pixel just outside the hex outline is
 * kept on the first pixel out and on the dashes, counted along each side's length on screen; rims elsewhere (decor)
 * stay solid, at the full outline width.
 */
function hexBorder({ anchor, metresPerPixel, radius, squash, outline }) {
  const sides = SIDES.map((_, k) => side(k, radius));
  const across = sides.map(({ normal }) => Math.hypot(normal.x, normal.z * squash));
  const lengths = sides.map(({ normal }) => (radius * Math.hypot(normal.z, normal.x * squash)) / metresPerPixel);
  const starts = lengths.map((_, k) => lengths.slice(0, k).reduce((sum, length) => sum + length, 0));
  const apothem = (radius * Math.sqrt(3)) / 2;
  return (x, y) => {
    const point = new THREE.Vector3((x + 0.5 - anchor[0]) * metresPerPixel, 0, ((y + 0.5 - anchor[1]) * metresPerPixel) / squash);
    const { side: k, beyond } = outside(point.x, point.z, radius);
    const pixels = (beyond * apothem * across[k]) / metresPerPixel;
    if (pixels < -1 || pixels > outline + 1) return true;
    if (pixels > 1) return false;
    const along = starts[k] + (point.clone().sub(sides[k].middle).dot(sides[k].tangent) / radius + 0.5) * lengths[k];
    return ((Math.floor(along) % (DASH + GAP)) + DASH + GAP) % (DASH + GAP) < DASH;
  };
}

/**
 * Renders the atlas for `tiles` (from loadTiles) in the map style. Returns:
 * - `png`: the atlas, one row per tile type (its variants), then one row per edge style (its six sides);
 * - `json`: the frame size and the anchor (the hex centre's pixel in every frame), the density, the hex size, the
 *   board pitches in pixels (`board`: per column, per row, and the rise per height step), the side names, and a rect
 *   per tile type and variant (`tiles`) and per edge piece (`edges`);
 * - `frames`: each frame's RGBA pixels, in the same shape: `frames.tiles[id][variant]`, `frames.edges[style][side]`;
 * - `problems`: the palette check's problems (AGENTS.md P3), by tile id or edge style.
 */
export async function renderAtlas(tiles, { map, kitStyle }) {
  const { hexWidth, pixelsPerMetre, elevation, outline, supersample, step } = map.render;
  const metresPerPixel = 1 / pixelsPerMetre;
  const radius = hexWidth / 2 / pixelsPerMetre;
  const rows = [];
  for (const tile of tiles) {
    const pieces = [];
    for (let variant = 0; variant < tile.meta.variants; variant++) pieces.push(await buildTile(tile, variant, kitStyle, radius));
    rows.push({ group: "tiles", id: tile.meta.id, ground: true, pieces });
  }
  for (const style of EDGE_STYLES) {
    rows.push({ group: "edges", id: style, ground: false, pieces: SIDES.map((_, k) => buildEdge(style, k, kitStyle, radius, step)) });
  }

  // The shared frame that fits every piece, at the map's fixed density, with the hex centre at `anchor`.
  const extent = emptyExtent();
  for (const row of rows) for (const piece of row.pieces) addToExtent(extent, new THREE.Group().add(piece), elevation);
  const pad = outline + 1;
  const anchor = [Math.ceil(-extent.min.x * pixelsPerMetre) + pad, Math.ceil(extent.max.y * pixelsPerMetre) + pad];
  const [width, height] = [anchor[0] + Math.ceil(extent.max.x * pixelsPerMetre) + pad, anchor[1] + Math.ceil(-extent.min.y * pixelsPerMetre) + pad];
  const reach = Math.max(width, height) * metresPerPixel * 4 + 1;
  const camera = spriteCamera({ elevation, anchor, width, height, metresPerPixel, reach });
  const { up } = screenAxes(elevation);
  const settings = { width, height, supersample, outline };
  const border = { ...settings, rim: hexBorder({ anchor, metresPerPixel, radius, squash: -up.z, outline }) };

  const columns = Math.max(...rows.map((row) => row.pieces.length));
  const sheet = new Uint8Array(columns * width * rows.length * height * 4);
  const layout = { tiles: {}, edges: {} };
  const frames = { tiles: {}, edges: {} };
  const problems = new Map();
  for (const [r, row] of rows.entries()) {
    const found = new Set();
    layout[row.group][row.id] = [];
    frames[row.group][row.id] = [];
    for (const [c, piece] of row.pieces.entries()) {
      const rect = { x: c * width, y: r * height, w: width, h: height };
      const model = await readModel(new Uint8Array(await toGlb(new THREE.Group().add(piece), { id: row.id })));
      for (const problem of paletteProblems(model, kitStyle)) found.add(problem);
      const pixels = renderSprite(model, camera, row.ground ? border : settings, map.ink, radius);
      for (let line = 0; line < height; line++) {
        sheet.set(pixels.subarray(line * width * 4, (line + 1) * width * 4), ((rect.y + line) * columns * width + rect.x) * 4);
      }
      layout[row.group][row.id].push(rect);
      frames[row.group][row.id].push(pixels);
    }
    if (found.size) problems.set(row.id, [...found]);
  }
  const pitch = (vector) => Number((vector.dot(up) * pixelsPerMetre).toFixed(3));
  const json = {
    name: map.name,
    frame: [width, height],
    anchor,
    pixelsPerMetre,
    hex: { width: hexWidth, radius: Number(radius.toFixed(4)), step },
    board: {
      column: Number((1.5 * radius * pixelsPerMetre).toFixed(3)),
      row: -pitch(new THREE.Vector3(0, 0, Math.sqrt(3) * radius)),
      rise: pitch(new THREE.Vector3(0, step, 0)),
    },
    sides: SIDES,
    ...layout,
  };
  return { png: encodeRgbaPng(columns * width, rows.length * height, sheet), json, frames, problems };
}
