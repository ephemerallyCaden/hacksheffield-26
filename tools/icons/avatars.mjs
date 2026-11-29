import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { decodePng, encodeRgbaPng, hexBytes } from "../creatures/png.mjs";
import { loadStyle } from "../creatures/style.mjs";
import { loadMapStyle } from "../map/style.mjs";
import { shrink } from "./cards.mjs";
import { FACE, HEM } from "./cosmetics.mjs";

// The leaderboard avatars (#439): a head-and-shoulders bust of the player, cropped from its idle frame facing the camera
// (direction `s`, frame 0 of mobile/assets/sprites/player-sprites.json) in each colourway, and a layer for each shop
// cosmetic to wear over it, cropped from its sprite (#237), which is drawn in that frame. Each is drawn the way the
// map's world layer is (mobile/src/render/shader.ts): scaled smooth, then pixelated, then inked round its silhouette in
// the map's ink. Each layer is inked round its own silhouette, so drawn in order they're inked the way the map inks
// objects drawn over each other. Deterministic: the same sheet and sprites give the same bytes.

/** The idle frame's anchor in the frame the cosmetics are drawn in: the sheet's, before #414 trimmed and packed it. */
const ANCHOR = [64, 104];
/** The bust: this square of that frame, from the top of the tallest hat down past the jumper's hem, to the charms. */
const WINDOW = { x: 24, y: 18, size: 80 };
/** The bust is drawn at this scale, 60 art pixels across: about 46 dp, zoomed 2×, on the demo phone. */
const SCALE = 0.75;
const BUST = WINDOW.size * SCALE;
/** The atlas's cells per row. */
const COLUMNS = 4;
/** The ramps the player is painted in (design/creatures/src/player.mjs), which each pixel is matched to. */
const PAINTS = ["orange", "pink", "stone", "navy", "wire"];
/** The legs' ramps, the trousers and boots: below the hem, a bust leaves them out. */
const LEGS = ["stone", "navy"];
/** The ramps a colourway repaints: the hood (and the mittens) are orange, the jumper pink. */
const HOOD = "orange";
const JUMPER = "pink";

/** Each colourway's hood and jumper, in the house ramps (design/creatures/style.json, P3). The first is the player's own. */
const COLOURWAYS = [
  { name: "base", hood: HOOD, jumper: JUMPER },
  { name: "lilac", hood: "purple", jumper: "yellow" },
  { name: "meadow", hood: "green", jumper: "sky" },
  { name: "harbour", hood: "navy", jumper: "orange" },
  { name: "heather", hood: "moss", jumper: "purple" },
  { name: "sunny", hood: "yellow", jumper: "navy" },
  { name: "seaside", hood: "sky", jumper: "red" },
  { name: "ember", hood: "red", jumper: "aqua" },
];

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** A ramp's light, base and shade as RGB bytes. */
function ramp(palette, name) {
  return [palette[`${name}-light`], palette[name], palette[`${name}-shade`]].map(hexBytes);
}

/** Where `rgb` lies on the segment from `a` to `b`: how far from it, and how far along it (0 to 1). */
function onSegment(rgb, a, b) {
  const ab = a.map((value, c) => b[c] - value);
  let along = 0;
  let length = 0;
  for (let c = 0; c < 3; c++) {
    along += ab[c] * (rgb[c] - a[c]);
    length += ab[c] * ab[c];
  }
  const u = clamp(along / (length || 1), 0, 1);
  return { distance: Math.hypot(a[0] + u * ab[0] - rgb[0], a[1] + u * ab[1] - rgb[1], a[2] + u * ab[2] - rgb[2]), u };
}

/** The ramp of `paints` ([name, ramp] pairs) whose light → base → shade line `rgb` lies nearest, and how far along it (0 to 1). */
function nearestPaint(rgb, paints) {
  let best = { distance: Infinity, name: "", t: 0 };
  for (const [name, [light, base, shade]] of paints) {
    for (const [a, b, start] of [[light, base, 0], [base, shade, 0.5]]) {
      const { distance, u } = onSegment(rgb, a, b);
      if (distance < best.distance) best = { distance, name, t: start + u / 2 };
    }
  }
  return best;
}

/** The colour `t` (0 to 1) along a ramp's light → base → shade line. */
function colourAt([light, base, shade], t) {
  const [a, b, u] = t <= 0.5 ? [light, base, t * 2] : [base, shade, t * 2 - 1];
  return a.map((value, c) => Math.round(value + (b[c] - value) * u));
}

/** The idle frame facing the camera, as a `size` × `size` RGBA frame with the player's feet at ANCHOR. */
function idleFrame(sheet, image) {
  const [size] = sheet.size;
  const { anchor, frames } = sheet.clips.idle;
  const rect = frames[sheet.directions.indexOf("s")][0];
  const [dx, dy] = [ANCHOR[0] - anchor[0], ANCHOR[1] - anchor[1]];
  const frame = new Uint8Array(size * size * 4);
  for (let y = 0; y < rect.h; y++) {
    const from = ((rect.y + y) * image.width + rect.x) * 4;
    frame.set(image.rgba.subarray(from, from + rect.w * 4), ((dy + y) * size + dx) * 4);
  }
  return frame;
}

/**
 * The frame as a bust, in `colourway`: each pixel matched to the ramp it's painted in. The legs (below HEM) are
 * cleared, so the bust ends at the jumper. Unless the colourway keeps them, the hood (and the mittens) move to the same
 * place along `hood`'s ramp and the jumper (but its FACE plate, which is pink-light too) along `jumper`'s, so the
 * hue-shifted shading carries over.
 */
function repaint(frame, size, palette, { hood, jumper }) {
  const paints = PAINTS.map((name) => [name, ramp(palette, name)]);
  const targets = { [HOOD]: hood === HOOD ? null : ramp(palette, hood), [JUMPER]: jumper === JUMPER ? null : ramp(palette, jumper) };
  const out = frame.slice();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      if (!frame[at + 3]) continue;
      const { name, t } = nearestPaint(frame.subarray(at, at + 3), paints);
      if (y >= HEM && LEGS.includes(name)) {
        out.fill(0, at, at + 4);
        continue;
      }
      const target = name === HOOD || (name === JUMPER && !FACE(x + 0.5, y + 0.5)) ? targets[name] : null;
      if (target) out.set(colourAt(target, t), at);
    }
  }
  return out;
}

/**
 * The bust of a `size`-pixel frame in the kit's pixel art: WINDOW area-averaged down by SCALE, opaque where it's at
 * least half covered and clear elsewhere, and inked in `ink` where an opaque pixel meets a clear one or the bust's edge.
 */
function bust(frame, size, ink) {
  const premultiplied = Float32Array.from(frame, (value, i) => (i % 4 === 3 ? value : (value * frame[i - (i % 4) + 3]) / 255));
  const { rgba: smooth } = shrink(premultiplied, size, WINDOW.x, WINDOW.y, WINDOW.size, WINDOW.size, SCALE);
  const opaque = (x, y) => x >= 0 && x < BUST && y >= 0 && y < BUST && smooth[(y * BUST + x) * 4 + 3] >= 127.5;
  const pixels = new Uint8Array(BUST * BUST * 4);
  for (let y = 0; y < BUST; y++) {
    for (let x = 0; x < BUST; x++) {
      if (!opaque(x, y)) continue;
      const at = (y * BUST + x) * 4;
      const edge = !opaque(x - 1, y) || !opaque(x + 1, y) || !opaque(x, y - 1) || !opaque(x, y + 1);
      const colour = edge ? ink : [0, 1, 2].map((c) => Math.round((smooth[at + c] * 255) / smooth[at + 3]));
      pixels.set([...colour, 255], at);
    }
  }
  return pixels;
}

/**
 * The avatar art from the repo at `root`: `png`, an atlas of BUST-pixel cells (each colourway's bust, then each
 * cosmetic's layer, in catalogue order), and `json`, where each cell is (and each colourway's ramps and each cosmetic's
 * slot). `missing` lists the cosmetics with no sprite to crop, which get no layer.
 */
export function avatarArt(root) {
  const file = (...parts) => path.join(root, ...parts);
  const sheet = JSON.parse(readFileSync(file("mobile/assets/sprites/player-sprites.json"), "utf8"));
  const [size, height] = sheet.size;
  if (size !== height) throw new Error(`player-sprites.json: avatars need a square frame, not ${size}×${height}`);
  const { palette } = loadStyle(file("design/creatures/style.json"));
  const ink = hexBytes(loadMapStyle(file("design/map/map-style.json")).map.ink);
  const economy = JSON.parse(readFileSync(file("catalogue/economy.v1.json"), "utf8"));

  const frame = idleFrame(sheet, decodePng(readFileSync(file("mobile/assets/sprites/player-sprites.png"))));
  const cells = COLOURWAYS.map((colourway) => ({ colourway, pixels: bust(repaint(frame, size, palette, colourway), size, ink) }));
  const missing = [];
  for (const cosmetic of economy.cosmetics) {
    const sprite = file("mobile/assets/sprites/cosmetics", `${cosmetic.sprite}.png`);
    if (!existsSync(sprite)) {
      missing.push(`sprites/avatars: no layer for ${cosmetic.id} (no sprites/cosmetics/${cosmetic.sprite}.png; run node tools/icons/build.mjs cosmetics)`);
      continue;
    }
    cells.push({ cosmetic, pixels: bust(decodePng(readFileSync(sprite)).rgba, size, ink) });
  }

  const width = COLUMNS * BUST;
  const atlas = new Uint8Array(width * Math.ceil(cells.length / COLUMNS) * BUST * 4);
  const layout = { bust: BUST, colourways: {}, cosmetics: {} };
  cells.forEach(({ colourway, cosmetic, pixels }, i) => {
    const [x, y] = [(i % COLUMNS) * BUST, Math.floor(i / COLUMNS) * BUST];
    for (let line = 0; line < BUST; line++) atlas.set(pixels.subarray(line * BUST * 4, (line + 1) * BUST * 4), ((y + line) * width + x) * 4);
    if (colourway) layout.colourways[colourway.name] = { x, y, hood: colourway.hood, jumper: colourway.jumper };
    else layout.cosmetics[cosmetic.id] = { x, y, slot: cosmetic.slot };
  });
  return { png: encodeRgbaPng(width, atlas.length / 4 / width, atlas), json: `${JSON.stringify(layout, null, 2)}\n`, missing };
}
