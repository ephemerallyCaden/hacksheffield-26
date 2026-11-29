// Builds the map and onboarding screens' pixel layers into design/screens/map-assets/.
// Usage: node design/screens/map-build.mjs
// Layers are drawn in map art pixels over the map tiles branch's preview board (7 x 7 H3 hexes) and line up with it:
// hex (q, r) is centred at x = 96q + 75, y = 63.582r + 31.791(q odd) + 15.099(1 - height) + 66.
import sharp from "sharp";
import { readFile, writeFile, mkdir, copyFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const out = join(here, "map-assets");
const T = JSON.parse(await readFile(join(repo, "design/ui/tokens.json"), "utf8"));
const C = T.color;
const MAP = {
  fog: { light: "#f6eed8", base: "#e5dac1", shade: "#d1b49f" },
  highlight: { light: "#fff59c", base: "#ffd339", shade: "#f09b48" },
  hint: { light: "#e4bef0", base: "#b08ada", shade: "#6e69b7" },
  deadzone: { light: "#8e9fbe", base: "#627195", shade: "#4e4a6f" },
};

const boardSrc = join(repo, ".sandboxes/map-tiles/design/map/out");
const boardPng = join(out, "board.png");
await mkdir(out, { recursive: true });
try {
  await access(join(boardSrc, "preview.png"));
  await copyFile(join(boardSrc, "preview.png"), boardPng);
  await copyFile(join(boardSrc, "preview.json"), join(out, "board.json"));
} catch {
  console.warn("map tiles preview not found; reusing map-assets/board.png");
}
const board = JSON.parse(await readFile(join(out, "board.json"), "utf8"));
const heightOf = new Map(board.hexes.map((h) => [`${h.q},${h.r}`, h.height]));

// The sheet extends the board by PAD art pixels on every side, so fog runs off the edge of any camera.
const PAD = 256;
const BW = 727;
const BH = 561;
const SW = BW + 2 * PAD;
const SH = BH + 2 * PAD;
const centre = (q, r) => {
  const h = heightOf.get(`${q},${r}`) ?? 1;
  return [PAD + 96 * q + 75, PAD + 63.582 * r + (Math.abs(q) % 2 ? 31.791 : 0) + 15.099 * (1 - h) + 66];
};
// The map tile's top face: 128 wide, 64 tall, 70 across the top (measured from tiles.png).
const inHex = (cx, cy, s = 1) => (x, y) => {
  const dy = Math.abs(y - cy) / s;
  const dx = Math.abs(x - cx) / s;
  return dy <= 32 && dx <= 64 - (29 / 32) * dy;
};
const allHexes = [];
for (let q = -4; q <= 10; q++) for (let r = -5; r <= 11; r++) allHexes.push([q, r]);
const hexAt = (x, y) => {
  const q0 = Math.round((x - PAD - 75) / 96);
  for (let q = q0 - 1; q <= q0 + 1; q++) {
    const r0 = Math.round((y - PAD - 66 - (Math.abs(q) % 2 ? 31.791 : 0)) / 63.582);
    for (let r = r0 - 1; r <= r0 + 1; r++) if (inHex(...centre(q, r))(x + 0.5, y + 0.5)) return allHexes.find(([a, b]) => a === q && b === r) ?? [q, r];
  }
  return undefined;
};

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  set(x, y, hex, a = 255) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const [r, g, b] = rgb(hex);
    this.d.set([r, g, b, a], i);
  }
  async save(name) {
    await sharp(Buffer.from(this.d.buffer), { raw: { width: this.w, height: this.h, channels: 4 } }).png().toFile(join(out, name));
  }
}
const key = (x, y) => y * SW + x;

// Seeded soft patches: a few big fog-light clouds per hex, never specks (P3).
function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * The fog sheet: parchment fog over every hex not in `revealed`, with the unexplored hexes' edges dashed in
 * fog.shade (hex graph paper) and an ink-hatched edge where fog meets the revealed land.
 * `opening` is a hex that is mid-reveal: its hole is the hex scaled by `openScale`.
 */
async function fogSheet(name, revealed, opening = null, openScale = 0.55) {
  const open = new Set(revealed.map(([q, r]) => `${q},${r}`));
  const img = new Img(SW, SH);
  const clear = new Uint8Array(SW * SH);
  const holes = revealed.map(([q, r]) => {
    const [cx, cy] = centre(q, r);
    const skirt = (heightOf.get(`${q},${r}`) ?? 1) === 1 ? 15 : 0;
    return (x, y) => inHex(cx, cy)(x, y) || inHex(cx, cy + skirt)(x, y);
  });
  if (opening) {
    const [cx, cy] = centre(...opening);
    holes.push(inHex(cx, cy, openScale));
  }
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) if (holes.some((f) => f(x + 0.5, y + 0.5))) clear[key(x, y)] = 1;

  const cell = new Int32Array(SW * SH).fill(-1);
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      if (clear[key(x, y)]) continue;
      const h = hexAt(x, y);
      cell[key(x, y)] = h ? allHexes.indexOf(h) : -2;
    }
  const patches = [];
  allHexes.forEach(([q, r]) => {
    if (open.has(`${q},${r}`)) return;
    const rnd = rand((q + 20) * 131 + (r + 20) * 977);
    if (rnd() > 0.6) return;
    const [cx, cy] = centre(q, r);
    const x0 = cx - 34 + rnd() * 40;
    const y0 = cy - 16 + rnd() * 16;
    const n = 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) patches.push([x0 + i * (12 + rnd() * 8), y0 + (i % 2 ? -4 : 2) * rnd(), 10 + rnd() * 10, 6 + rnd() * 4]);
  });
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      const k = key(x, y);
      if (clear[k]) continue;
      const lit = patches.some(([px, py, rx, ry]) => ((x + 0.5 - px) / rx) ** 2 + ((y + 0.5 - py) / ry) ** 2 <= 1);
      img.set(x, y, lit ? MAP.fog.light : MAP.fog.base);
      const c = cell[k];
      const edge = (x + 1 < SW && cell[key(x + 1, y)] !== c && !clear[key(x + 1, y)]) || (y + 1 < SH && cell[key(x, y + 1)] !== c && !clear[key(x, y + 1)]);
      if (edge && x % 5 < 3) img.set(x, y, MAP.fog.shade);
    }
  // The fog's edge on revealed land: a 2-pixel shade lip, a solid ink line, and short ink hatches into the fog.
  const near = (x, y, d) => {
    for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (Math.abs(i) + Math.abs(j) <= d && x + i >= 0 && y + j >= 0 && x + i < SW && y + j < SH && clear[key(x + i, y + j)]) return true;
    return false;
  };
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) {
      if (clear[key(x, y)]) continue;
      if (near(x, y, 1)) img.set(x, y, C.ink);
      else if (near(x, y, 3)) img.set(x, y, MAP.fog.shade);
      else if (near(x, y, 7) && (x + y) % 8 < 2 && (x - y + 1024) % 16 < 9) img.set(x, y, C.inkSoft);
    }
  await img.save(name);
}

/** A hint area: a faint wash over a group of hexes with an opaque dashed rim, and for dead zones opaque hatching. */
async function hintSheet(name, hexes, ramp, alpha, hatch = false, revealed = []) {
  const img = new Img(SW, SH);
  const inside = new Uint8Array(SW * SH);
  const fs = hexes.map(([q, r]) => inHex(...centre(q, r)));
  // Hints live in the fog only: keep clear of revealed land (and its raised skirt) by a few pixels.
  const land = revealed.map(([q, r]) => {
    const [cx, cy] = centre(q, r);
    return (x, y) => inHex(cx, cy, 1.06)(x, y) || inHex(cx, cy + 15, 1.06)(x, y);
  });
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++) if (fs.some((f) => f(x + 0.5, y + 0.5)) && !land.some((f) => f(x + 0.5, y + 0.5))) inside[key(x, y)] = 1;
  for (let y = 1; y < SH - 1; y++)
    for (let x = 1; x < SW - 1; x++) {
      const k = key(x, y);
      if (!inside[k]) continue;
      const border = !inside[k - 1] || !inside[k + 1] || !inside[k - SW] || !inside[k + SW];
      const inner = !border && (!inside[k - 2] || !inside[k + 2] || !inside[k - 2 * SW] || !inside[k + 2 * SW]);
      if (border) {
        if ((x + y) % 6 < 4) img.set(x, y, ramp.shade);
      } else if (inner) img.set(x, y, ramp.light);
      else if (hatch && (x + y) % 10 < 2) img.set(x, y, ramp.shade);
      else img.set(x, y, ramp.base, Math.round(alpha * 255));
    }
  await img.save(name);
}

/** The player's current hex: the map's warm yellow glow (highlight at 0.55) with a light rim. */
async function hereHex() {
  const img = new Img(132, 68);
  const f = inHex(66, 34);
  const g = inHex(66, 34, 0.9);
  for (let y = 0; y < 68; y++)
    for (let x = 0; x < 132; x++) {
      if (!f(x + 0.5, y + 0.5)) continue;
      if (!g(x + 0.5, y + 0.5)) img.set(x, y, MAP.highlight.light);
      else img.set(x, y, MAP.highlight.base, 100);
    }
  await img.save("here.png");
}

/** The hex being revealed: its outline, dashed in highlight light with an ink edge. */
async function targetRing() {
  const img = new Img(136, 72);
  const outer = inHex(68, 36);
  const mid = inHex(68, 36, 0.96);
  const inner = inHex(68, 36, 0.92);
  for (let y = 0; y < 72; y++)
    for (let x = 0; x < 136; x++) {
      const p = [x + 0.5, y + 0.5];
      if ((x + y) % 7 >= 4) continue;
      if (outer(...p) && !mid(...p)) img.set(x, y, MAP.highlight.light);
      else if (mid(...p) && !inner(...p)) img.set(x, y, C.ink);
    }
  await img.save("target.png");
}

/** Footprints: a dashed trail of 2 x 2 action-yellow steps between two points, in sheet pixels. */
async function trail(name, from, to) {
  const img = new Img(SW, SH);
  const [x0, y0] = from;
  const [x1, y1] = to;
  const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 7);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) img.set(x + dx, y + dy, MAP.highlight.light);
    for (const [dx, dy] of [[-1, 0], [2, 0], [-1, 1], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]]) img.set(x + dx, y + dy, C.ink);
  }
  await img.save(name);
}

/** The journal cover for the splash: leather debossed with the map's hex tiling, a dashed stitch, brass corners. 206 x 458 art px. */
async function cover() {
  const w = 206;
  const h = 458;
  const img = new Img(w, h);
  // Debossed tiles: 40 x 20 flat-top hexes, 30 apart; each edge is a shade line with a light line under it.
  const cellOf = (x, y) => {
    const q0 = Math.round(x / 30);
    let best = null;
    for (let q = q0 - 1; q <= q0 + 1; q++) {
      const r0 = Math.round((y - (q % 2 ? 10 : 0)) / 20);
      for (let r = r0 - 1; r <= r0 + 1; r++) {
        const cx = q * 30;
        const cy = r * 20 + (q % 2 ? 10 : 0);
        const dy = Math.abs(y + 0.5 - cy);
        const dx = Math.abs(x + 0.5 - cx);
        if (dy <= 10 && dx <= 20 - dy) best = `${q},${r}`;
      }
    }
    return best;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = cellOf(x, y);
      const edge = c !== cellOf(x + 1, y) || c !== cellOf(x, y + 1);
      const under = !edge && (cellOf(x, y - 1) !== c || cellOf(x - 1, y - 1) !== c);
      img.set(x, y, edge ? C.leather.shade : under ? C.leather.light : C.leather.base);
      const inset = Math.min(x, y, w - 1 - x, h - 1 - y);
      if (inset >= 1 && inset <= 9) img.set(x, y, inset <= 2 ? C.leather.shade : C.leather.base);
      if (inset === 6 && (x + y) % 5 < 3) img.set(x, y, C.paper.shade);
      if (inset === 0) img.set(x, y, C.ink);
    }
  for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w - 1, 0, -1, 1], [0, h - 1, 1, -1], [w - 1, h - 1, -1, -1]])
    for (let j = 0; j < 22; j++)
      for (let i = 0; i < 22 - j; i++) {
        const x = cx + sx * i;
        const y = cy + sy * j;
        const rimPx = i + j === 21 || i === 0 || j === 0;
        img.set(x, y, rimPx ? C.ink : i + j < 8 ? MAP.highlight.light : i < j ? MAP.highlight.shade : MAP.highlight.base);
      }
  await img.save("cover.png");
}

async function frame(clip, dir, f, name) {
  const meta = JSON.parse(await readFile(join(repo, "design/creatures/out/player-sprites.json"), "utf8"));
  const fr = meta.clips[clip].frames[meta.directions.indexOf(dir)][f];
  await sharp(join(repo, "design/creatures/out/player-sprites.png")).extract({ left: fr.x, top: fr.y, width: fr.w, height: fr.h }).toFile(join(out, name));
}

// The demo route: the player came up the lake's west shore, is standing on the path hex (3,1), walks into
// the town hex (4,1), and a hidden-gem hint and a dead zone lie in the fog to the east.
const trailHexes = [[0, 2], [0, 3], [1, 1], [1, 2], [1, 3], [1, 4], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [3, 1], [3, 2], [3, 3], [3, 4]];
const gem = [[4, 3], [4, 4], [5, 3]];
const dead = [[4, 0], [5, 0], [5, 1]];
await Promise.all([
  fogSheet("fog-rest.png", trailHexes),
  fogSheet("fog-walk.png", trailHexes, [4, 1], 0.55),
  fogSheet("fog-arrived.png", [...trailHexes, [4, 1]]),
  hintSheet("hint-gem.png", gem, MAP.hint, 0.18, false, [...trailHexes, [4, 1]]),
  hintSheet("hint-dead.png", dead, MAP.deadzone, 0.15, true, [...trailHexes, [4, 1]]),
  hereHex(),
  targetRing(),
  trail("trail-walk.png", centre(3, 1).map((v, i) => v + (i ? 4 : 0)), [centre(4, 1)[0] - 22, centre(4, 1)[1] + 14]),
  cover(),
  frame("run", "ne", 3, "player-run-ne.png"),
  frame("idle", "s", 0, "player-idle-s.png"),
  frame("cheer", "s", 9, "player-cheer-s.png"),
]);
const pos = Object.fromEntries([[3, 1], [4, 1], [4, 3], [5, 0]].map(([q, r]) => [`${q},${r}`, centre(q, r).map((v) => +v.toFixed(1))]));
await writeFile(join(out, "layout.json"), JSON.stringify({ pad: PAD, sheet: [SW, SH], board: [BW, BH], centres: pos }, null, 2) + "\n");
console.log("hex centres (sheet px):", pos);
