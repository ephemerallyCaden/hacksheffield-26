// The tile atlas (#99): every tile type and variant and every edge piece, rendered as pixel art in one shared frame.
import * as THREE from "three";
import { toGlb } from "../creatures/export.mjs";
import { paletteProblems } from "../creatures/inspect.mjs";
import { readModel } from "../creatures/model.mjs";
import { encodeRgbaPng } from "../creatures/png.mjs";
import { idModel, renderIds, renderSprite } from "../creatures/render.mjs";
import { addToExtent, emptyExtent, screenAxes, spriteCamera } from "../creatures/sprites.mjs";
import { bankStyle, buildBank, buildEdge, EDGE_STYLES } from "./edges.mjs";
import { GROUND, SIDES, WATER, outside, side } from "./hex.mjs";
import { inPart } from "../creatures/bake.mjs";
import { buildTile } from "./tile.mjs";

// The hex border, as map-style.json's notes ask: one pixel of ink, in dashes of 3 with gaps of 2, at tile scale.
const [DASH, GAP] = [3, 2];

/** The object IDs the atlas reserves (design/map/README.md → The object-ID atlas); its objects count up from `next`. */
export const IDS = { ground: 0, fog: 1, next: 2 };

/**
 * Where the silhouette rim of a tile's ground layer (its hex border) is drawn: on the first pixel outside the hex
 * outline, on the dashes, counted along each side's length on screen.
 */
function hexBorder({ anchor, metresPerPixel, radius, squash }) {
  const sides = SIDES.map((_, k) => side(k, radius));
  const across = sides.map(({ normal }) => Math.hypot(normal.x, normal.z * squash));
  const lengths = sides.map(({ normal }) => (radius * Math.hypot(normal.z, normal.x * squash)) / metresPerPixel);
  const starts = lengths.map((_, k) => lengths.slice(0, k).reduce((sum, length) => sum + length, 0));
  const apothem = (radius * Math.sqrt(3)) / 2;
  return (x, y) => {
    const point = new THREE.Vector3((x + 0.5 - anchor[0]) * metresPerPixel, 0, ((y + 0.5 - anchor[1]) * metresPerPixel) / squash);
    const { side: k, beyond } = outside(point.x, point.z, radius);
    if ((beyond * apothem * across[k]) / metresPerPixel > 1) return false;
    const along = starts[k] + (point.clone().sub(sides[k].middle).dot(sides[k].tangent) / radius + 0.5) * lengths[k];
    return ((Math.floor(along) % (DASH + GAP)) + DASH + GAP) % (DASH + GAP) < DASH;
  };
}

/**
 * Renders the atlas for `tiles` (from loadTiles) in the map style. A tile is rendered as two layers: its ground (the
 * mesh `tile.ground` made, with the dashed hex border) and its props (everything else, with solid rims, free to
 * overhang the hex), and as both together. Returns:
 * - `png`: the atlas: per tile type, a row of its variants whole, one of their grounds and one of their props; then
 *   one row per edge style (its six sides), and one per land tile variant for its bank down to water
 *   (`bank-<tile>-<variant>`). An edge piece's ground (a bank, a shoreline's shallows) has no ink rim; the rest of it
 *   does;
 * - `json`: the frame size and the anchor (the hex centre's pixel in every frame), the density, the hex size, the
 *   board pitches in pixels (`board`: per column, per row, and the rise per height step), the side names, and rects
 *   per tile type and variant (`tiles`, and `layers.ground` and `layers.props`) and per edge piece (`edges`);
 * - `frames`: each frame's RGBA pixels, in the same shape (`frames.tiles`, `frames.ground`, `frames.props`,
 *   `frames.edges`);
 * - `problems`: the palette check's problems (AGENTS.md P3), by tile id or edge style.
 *
 * `plans` ({ tile, plan } each) are pieces made for particular hexes: each is built from its `plan` and added after
 * its tile's own variants, in order, as variant `meta.variants + n`. They get no banks. `sprites` ({ id, pieces } each)
 * are props drawn on their own, such as clumps of tall grass, each piece in the shared frame with its pivot at the
 * anchor (`json.sprites[id]`, `frames.sprites[id]`). With `render.smooth`, every frame is antialiased with no ink,
 * and `ids` holds the object-ID atlas (design/map/README.md → The object-ID atlas): its `frames`, in the same shape as
 * `frames`, its `png`, in the same layout as `png`, and `next`, the first ID it left unused. Otherwise `ids` is null.
 */
export async function renderAtlas(tiles, { map, kitStyle }, plans = [], sprites = []) {
  const { hexWidth, pixelsPerMetre, elevation, outline, supersample, step } = map.render;
  const metresPerPixel = 1 / pixelsPerMetre;
  const radius = hexWidth / 2 / pixelsPerMetre;
  const rows = [];
  for (const tile of tiles) {
    const pieces = [];
    for (let variant = 0; variant < tile.meta.variants; variant++) pieces.push(await buildTile(tile, variant, kitStyle, radius));
    const own = plans.filter((piece) => piece.tile === tile.meta.id);
    for (const [n, { plan }] of own.entries()) pieces.push(await buildTile(tile, tile.meta.variants + n, kitStyle, radius, plan));
    rows.push({ group: "tiles", id: tile.meta.id, ground: true, pieces, variants: tile.meta.variants });
  }
  for (const { id, pieces } of sprites) rows.push({ group: "sprites", id, ground: false, pieces, whole: true });
  for (const style of EDGE_STYLES) {
    rows.push({ group: "edges", id: style, ground: false, pieces: SIDES.map((_, k) => buildEdge(style, k, kitStyle, radius, step)) });
  }
  // Every land tile variant's bank down to water, in that variant's ground, so its pattern runs on from the hex's.
  for (const { id, pieces, variants } of rows.filter((row) => row.group === "tiles" && row.id !== WATER)) {
    for (const [variant, piece] of pieces.slice(0, variants).entries()) {
      const ground = piece.getObjectByName(GROUND);
      if (!ground) continue;
      const banks = SIDES.map((_, k) => buildBank(id, variant, ground, k, kitStyle, radius, step));
      rows.push({ group: "edges", id: bankStyle(id, variant), ground: false, pieces: banks, bank: true });
    }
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
  const settings = { width, height, supersample, outline, smooth: map.render.smooth };
  // A tile's ground takes ink only on its dashed border: none where a path, a lawn or a square lies on it.
  const border = { ...settings, inner: false, rim: hexBorder({ anchor, metresPerPixel, radius, squash: -up.z }) };

  const problems = new Map();
  const { smooth } = map.render;
  let next = IDS.next;
  // Each object's ID: a tile's ground is the ground; one ID each for a tile's other top-level parts (a house, a tree,
  // a tuft), back to front, as the post-process wants them in draw order (it inks the larger ID's side); one for a
  // sprite (a clump of tall grass, its blades and all), for an edge style's pieces but their ground (so a cliff runs
  // on round a hex and down its steps unbroken), and one for every bank.
  const objects = new Map();
  const idOf = (key) => {
    if (!objects.has(key)) objects.set(key, next++);
    return objects.get(key);
  };
  const objectId = (row, piece) => (mesh) => {
    if (row.bank) return idOf("bank");
    if (row.whole) return idOf(piece);
    if (inPart(mesh, piece, GROUND)) return IDS.ground;
    if (row.group === "edges") return idOf(`edge:${row.id}`);
    let part = mesh;
    while (part.parent !== piece) part = part.parent;
    return idOf(part);
  };
  /** Numbers a tile piece's top-level parts but its ground back to front: by where they stand, north to south, then west to east. */
  const rankParts = (piece) => {
    piece.updateWorldMatrix(true, true);
    const standing = piece.children.filter((part) => {
      let found = false;
      part.traverse((node) => {
        if (node.isMesh && !inPart(node, piece, GROUND)) found = true;
      });
      return found;
    });
    const at = new Map(standing.map((part) => [part, new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3())]));
    for (const part of standing.sort((a, b) => at.get(a).z - at.get(b).z || at.get(a).x - at.get(b).x)) idOf(part);
  };
  /**
   * The meshes of `piece` that `keep` picks, rendered with `options`, and with `smooth` their object
   * IDs by `ids(mesh)` too, as [pixels, ID pixels or null]; their palette problems are noted under `id`.
   */
  async function render(piece, id, options, keep, ids) {
    const hidden = [];
    piece.traverse((node) => {
      if (node.isMesh && node.visible && !keep(node)) hidden.push(node);
    });
    for (const node of hidden) node.visible = false;
    const root = new THREE.Group().add(piece);
    const model = await readModel(new Uint8Array(await toGlb(root, { id })));
    const objectIds = smooth ? renderIds(idModel(root, ids), camera, options) : null;
    for (const node of hidden) node.visible = true;
    const found = paletteProblems(model, kitStyle);
    if (found.length) problems.set(id, [...new Set([...(problems.get(id) ?? []), ...found])]);
    return [renderSprite(model, camera, options, map.ink, radius), objectIds];
  }
  /** `top` over `bottom`, straight alpha. */
  const over = (top, bottom) => {
    const out = new Uint8Array(bottom.length);
    for (let i = 0; i < bottom.length; i += 4) {
      const [a, b] = [top[i + 3] / 255, bottom[i + 3] / 255];
      const alpha = a + b * (1 - a);
      if (!alpha) continue;
      for (let c = 0; c < 3; c++) out[i + c] = Math.round((top[i + c] * a + bottom[i + c] * b * (1 - a)) / alpha);
      out[i + 3] = Math.round(alpha * 255);
    }
    return out;
  };
  /** ID pixels `top` over `bottom`: IDs never blend. */
  const overIds = (top, bottom) => {
    if (!top) return null;
    const out = bottom.slice();
    for (let i = 0; i < top.length; i += 4) if (top[i + 3]) out.set(top.subarray(i, i + 4), i);
    return out;
  };

  // Each tile row becomes three atlas rows (whole, ground, props); each edge row one. Each piece is its pixels and
  // its ID pixels (or null).
  const sheetRows = [];
  // An edge piece's ground takes no ink at all: no rim, and no overlap lines where a slope turns from the camera.
  const bare = { ...settings, outline: 0 };
  for (const row of rows) {
    if (!row.ground) {
      const pieces = [];
      for (const piece of row.pieces) {
        const isGround = (node) => inPart(node, piece, GROUND);
        const ids = objectId(row, piece);
        const [ground, groundIds] = await render(piece, row.id, bare, isGround, ids);
        const [rest, restIds] = await render(piece, row.id, settings, (node) => !isGround(node), ids);
        pieces.push([over(rest, ground), overIds(restIds, groundIds)]);
      }
      sheetRows.push({ group: row.group === "sprites" ? "sprites" : "edges", id: row.id, pieces });
      continue;
    }
    const [whole, grounds, props] = [[], [], []];
    for (const piece of row.pieces) {
      const isGround = (node) => inPart(node, piece, GROUND);
      rankParts(piece);
      const ids = objectId(row, piece);
      grounds.push(await render(piece, row.id, border, isGround, ids));
      props.push(await render(piece, row.id, settings, (node) => !isGround(node), ids));
      const [[top, topIds], [bottom, bottomIds]] = [props.at(-1), grounds.at(-1)];
      whole.push([over(top, bottom), overIds(topIds, bottomIds)]);
    }
    sheetRows.push({ group: "tiles", id: row.id, pieces: whole }, { group: "ground", id: row.id, pieces: grounds }, { group: "props", id: row.id, pieces: props });
  }

  const columns = Math.max(...sheetRows.map((row) => row.pieces.length));
  const layout = { tiles: {}, ground: {}, props: {}, edges: {}, sprites: {} };
  const frames = { tiles: {}, ground: {}, props: {}, edges: {}, sprites: {} };
  const idFrames = { tiles: {}, ground: {}, props: {}, edges: {}, sprites: {} };
  for (const [r, row] of sheetRows.entries()) {
    frames[row.group][row.id] = row.pieces.map(([pixels]) => pixels);
    idFrames[row.group][row.id] = row.pieces.map(([, ids]) => ids);
    layout[row.group][row.id] = row.pieces.map((_, c) => ({ x: c * width, y: r * height, w: width, h: height }));
  }
  /** An atlas image of `framesOf` (frames or idFrames), built only when asked for (the app's map pack repacks the frames itself). */
  const encode = (framesOf) => {
    const sheet = new Uint8Array(columns * width * sheetRows.length * height * 4);
    for (const [r, row] of sheetRows.entries()) {
      for (const [c, pixels] of framesOf[row.group][row.id].entries()) {
        for (let line = 0; line < height; line++) {
          sheet.set(pixels.subarray(line * width * 4, (line + 1) * width * 4), ((r * height + line) * columns * width + c * width) * 4);
        }
      }
    }
    return encodeRgbaPng(columns * width, sheetRows.length * height, sheet);
  };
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
    tiles: layout.tiles,
    layers: { ground: layout.ground, props: layout.props },
    edges: layout.edges,
    ...(sprites.length ? { sprites: layout.sprites } : {}),
  };
  return {
    get png() {
      return encode(frames);
    },
    json,
    frames,
    ids: smooth
      ? {
          frames: idFrames,
          get png() {
            return encode(idFrames);
          },
          next,
        }
      : null,
    problems,
  };
}
