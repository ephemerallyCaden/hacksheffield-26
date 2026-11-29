// Builds the UI kit's pixel assets (design/ui/kit/assets/) from tokens.json and the creature renders.
// Usage: node design/ui/tools/make-assets.mjs
// Every asset is drawn at 1 image pixel = 1 art pixel; the kit shows it at 2 dp per pixel (tokens.pixel.unit).
import sharp from "sharp";
import { readFile, readdir, writeFile, mkdir, copyFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const ui = join(here, "..");
const repo = join(ui, "..", "..");
const out = join(ui, "kit", "assets");
const T = JSON.parse(await readFile(join(ui, "tokens.json"), "utf8"));
const C = T.color;
const style = JSON.parse(await readFile(join(repo, "design/creatures/style.json"), "utf8"));
const P = style.palette;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  in(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x, y, hex) {
    if (!this.in(x, y)) return;
    const i = (y * this.w + x) * 4;
    const [r, g, b] = rgb(hex);
    this.d[i] = r;
    this.d[i + 1] = g;
    this.d[i + 2] = b;
    this.d[i + 3] = 255;
  }
  on(x, y) {
    return this.in(x, y) && this.d[(y * this.w + x) * 4 + 3] > 0;
  }
  async save(name) {
    const png = await sharp(Buffer.from(this.d.buffer), { raw: { width: this.w, height: this.h, channels: 4 } })
      .png()
      .toBuffer();
    await writeFile(join(out, name), png);
  }
}

// A mask is a Set of "x,y" keys; shapes are predicates on pixel centres.
const key = (x, y) => `${x},${y}`;
function mask(w, h, inside) {
  const m = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x + 0.5, y + 0.5)) m.add(key(x, y));
  return m;
}
const pts = (m) => [...m].map((k) => k.split(",").map(Number));
const union = (...ms) => new Set(ms.flatMap((m) => [...m]));
const minus = (a, b) => new Set([...a].filter((k) => !b.has(k)));
const shift = (m, dx, dy) => new Set(pts(m).map(([x, y]) => key(x + dx, y + dy)));

// Pixels outside m that touch it on a side: the 1-pixel ink rim.
function rim(m) {
  const r = new Set();
  for (const [x, y] of pts(m))
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(x + dx, y + dy);
      if (!m.has(k)) r.add(k);
    }
  return r;
}

// Keeps a dash pattern (on, off) along a rim by walking its pixels from the top, like the map's dashed hex borders.
function dashed(r, on = 3, off = 2) {
  const left = new Set(r);
  const keep = new Set();
  while (left.size) {
    const start = pts(left).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
    const queue = [[...start, 0]];
    left.delete(key(...start));
    while (queue.length) {
      const [x, y, d] = queue.shift();
      if (d % (on + off) < on) keep.add(key(x, y));
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const k = key(x + dx, y + dy);
        if (left.has(k)) {
          left.delete(k);
          queue.push([x + dx, y + dy, d + 1]);
        }
      }
    }
  }
  return keep;
}

// The tile: a flat-top hex, twice as wide as tall, with 45° stepped sides (the map's H3 tile in 3/4 view).
const tileHex = (w, h, ox = 0, oy = 0) => (x, y) => {
  const dy = Math.abs(y - oy - h / 2);
  const dx = Math.abs(x - ox - w / 2);
  return dy <= h / 2 && dx <= w / 2 - (w / 4) * (dy / (h / 2));
};
// The gem: a pointy-top hex with 2:1 stepped slopes (the iso block seen front-on).
const gemHex = (w, h, ox = 0, oy = 0) => (x, y) => {
  const dx = Math.abs(x - ox - w / 2);
  const dy = Math.abs(y - oy - h / 2);
  return dx <= w / 2 && dy <= h / 2 - (w / 4) * (dx / (w / 2));
};
const ellipse = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

function paint(img, m, hex) {
  for (const [x, y] of pts(m)) img.set(x, y, hex);
}
// Three-tone diagonal light from the top left, the way the Locals are toned.
function tone(img, m, ramp, cx, cy, t = 0.28) {
  const ps = pts(m);
  const span = Math.max(...ps.map(([x, y]) => Math.abs(x + 0.5 - cx) + Math.abs(y + 0.5 - cy))) || 1;
  for (const [x, y] of ps) {
    const l = -((x + 0.5 - cx) + (y + 0.5 - cy)) / span;
    img.set(x, y, l > t ? ramp.light : l < -t ? ramp.shade : ramp.base);
  }
}

/* ---------- tiles: journal plates, the Interact button, the loader, the stamp ---------- */

function plate(w, ramp, { fog = false } = {}) {
  const h = w / 2;
  const skirt = fog ? 2 : 3;
  const img = new Img(w + 2, h + skirt + 2);
  const top = mask(img.w, img.h, tileHex(w, h, 1, 1));
  let side = new Set();
  for (let k = 1; k <= skirt; k++) side = union(side, shift(top, 0, k));
  side = minus(side, top);
  const all = union(top, side);
  paint(img, side, ramp.shade);
  paint(img, top, ramp.base);
  paint(img, new Set([...top].filter((k) => ellipse(1 + w * 0.38, 1 + h * 0.4, w * 0.27, h * 0.24)(...k.split(",").map((n) => +n + 0.5)))), ramp.light);
  if (!fog)
    paint(img, new Set([...top].filter((k) => ellipse(1 + w * 0.7, 1 + h * 0.64, w * 0.12, h * 0.12)(...k.split(",").map((n) => +n + 0.5)))), ramp.light);
  const r = rim(all);
  paint(img, fog ? dashed(r) : r, C.ink);
  return img;
}

function tileButton(w, ramp, state) {
  const h = w / 2;
  const lip = 4;
  const img = new Img(w + 2, h + lip + 2);
  const down = state === "down" || state === "off";
  const oy = 1 + (down ? lip - 1 : 0);
  const face = mask(img.w, img.h, tileHex(w, h, 1, oy));
  let side = new Set();
  for (let k = 1; k <= (down ? 1 : lip); k++) side = union(side, shift(face, 0, k));
  side = minus(side, face);
  paint(img, side, ramp.shade);
  paint(img, face, ramp.base);
  // A 2-pixel light band inside the upper edges, and one big warm patch.
  const band = new Set([...face].filter((k) => {
    const [x, y] = k.split(",").map(Number);
    return !face.has(key(x, y - 1)) || !face.has(key(x, y - 2)) || !face.has(key(x - 1, y - 1));
  }));
  paint(img, band, ramp.light);
  if (state !== "off")
    paint(img, new Set([...face].filter((k) => ellipse(1 + w * 0.3, oy + h * 0.36, w * 0.13, h * 0.13)(...k.split(",").map((n) => +n + 0.5)))), ramp.light);
  const r = rim(union(face, side));
  paint(img, state === "off" ? dashed(r) : r, C.ink);
  return img;
}

function loaderHex(full) {
  const w = 16;
  const h = 8;
  const img = new Img(w + 2, h + 2);
  const m = mask(img.w, img.h, tileHex(w, h, 1, 1));
  if (full) {
    paint(img, m, C.action.base);
    paint(img, new Set([...m].filter((k) => !m.has(key(+k.split(",")[0], +k.split(",")[1] - 2)))), C.action.light);
    paint(img, rim(m), C.ink);
  } else {
    paint(img, m, C.fog.light);
    paint(img, dashed(rim(m), 2, 2), C.ink);
  }
  return img;
}

function stamp(w, ink) {
  const h = w / 2;
  const img = new Img(w + 2, h + 2);
  const outer = mask(img.w, img.h, tileHex(w, h, 1, 1));
  const inner = mask(img.w, img.h, tileHex(w - 8, h - 4, 5, 3));
  paint(img, rim(outer), ink);
  paint(img, dashed(rim(inner)), ink);
  return img;
}

// The AR ground ring: a dashed tile outline where the object meets the surface.
function ring(w, hex) {
  const h = w / 2;
  const img = new Img(w + 4, h + 4);
  const m = mask(img.w, img.h, tileHex(w, h, 2, 2));
  const r = rim(m);
  const r2 = minus(rim(union(m, r)), m);
  paint(img, dashed(union(r, r2)), hex);
  return img;
}

/* ---------- gems: tier pips, the level badge, family badges, the "!" marker ---------- */

function gemInto(img, ox, oy, w, h, ramp, { bevel = 2, shine = true } = {}) {
  const outer = mask(img.w, img.h, gemHex(w, h, ox, oy));
  const inner = mask(img.w, img.h, gemHex(w - 2 * bevel, h - 2 * bevel - 1, ox + bevel, oy + bevel + 0.5));
  const cx = ox + w / 2;
  const cy = oy + h / 2;
  for (const [x, y] of pts(minus(outer, inner))) {
    const a = (Math.atan2((y + 0.5 - cy) * (w / h), x + 0.5 - cx) * 180) / Math.PI;
    const lit = a < -30 || a > 150;
    img.set(x, y, lit ? ramp.light : ramp.shade);
  }
  paint(img, inner, ramp.base);
  if (shine) {
    const sx = Math.round(cx - w * 0.22);
    const sy = Math.round(cy - h * 0.2);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]) if (inner.has(key(sx + dx, sy + dy))) img.set(sx + dx, sy + dy, ramp.light);
  }
  return outer;
}

function gem(w, h, ramp, opts) {
  const img = new Img(w + 2, h + 2);
  const m = gemInto(img, 1, 1, w, h, ramp, opts);
  paint(img, rim(m), C.ink);
  return img;
}

function marker() {
  const w = 28;
  const h = 34;
  const img = new Img(w + 2, h + 2);
  const m = gemInto(img, 1, 1, w, h, C.action, { bevel: 3, shine: false });
  const cx = 1 + w / 2;
  const bar = mask(img.w, img.h, (x, y) => Math.abs(x - cx) <= 2.5 && y > 7 && y < 22 - (Math.abs(x - cx) > 1.5 ? 1 : 0));
  const dot = mask(img.w, img.h, (x, y) => Math.abs(x - cx) <= 2.5 && y > 24 && y < 29);
  paint(img, union(bar, dot), C.ink);
  for (const [dx, dy] of [[-6, 6], [-5, 6], [-6, 7], [-6, 8], [-5, 7]]) img.set(Math.floor(cx) + dx, dy + 1, C.white.light);
  paint(img, rim(m), C.ink);
  return img;
}

function badge(ramp, glyph) {
  const w = 28;
  const h = 32;
  const img = new Img(w + 2, h + 12);
  const ribbon = mask(img.w, img.h, (x, y) => {
    const leftTail = x > 5 && x < 12 && y > 20 && y < 42 - (x - 5) * 0.5;
    const rightTail = x > 18 && x < 25 && y > 20 && y < 42 - (25 - x) * 0.5;
    return leftTail || rightTail;
  });
  paint(img, ribbon, C.leather.base);
  paint(img, new Set([...ribbon].filter((k) => +k.split(",")[0] === 6 || +k.split(",")[0] === 19)), C.leather.light);
  const g = gemInto(img, 1, 1, w, h, ramp, { bevel: 3, shine: false });
  paint(img, rim(union(ribbon, g)), C.ink);
  stampIcon(img, glyph, Math.round(1 + w / 2 - glyph.img.w / 2), Math.round(1 + h / 2 - glyph.img.h / 2));
  return img;
}

function stampIcon(img, glyph, ox, oy) {
  for (let y = 0; y < glyph.img.h; y++)
    for (let x = 0; x < glyph.img.w; x++) {
      const i = (y * glyph.img.w + x) * 4;
      if (glyph.img.d[i + 3]) {
        const j = ((oy + y) * img.w + ox + x) * 4;
        img.d.set(glyph.img.d.subarray(i, i + 4), j);
      }
    }
}

// An empty badge recess: the gem's outline, dashed, on fog.
function gemSlot() {
  const w = 28;
  const h = 32;
  const img = new Img(w + 2, h + 12);
  const m = mask(img.w, img.h, gemHex(w, h, 1, 1));
  paint(img, m, C.fog.base);
  paint(img, dashed(rim(m)), C.ink);
  return img;
}

// Hex graph paper: the journal's page pattern, a repeating 60 x 20 tile of dashed tile-hex edges.
function hexPaper() {
  const w = 40;
  const h = 20;
  const img = new Img(60, 20);
  const centres = [];
  for (let i = -1; i <= 2; i++) for (let j = -1; j <= 1; j++) centres.push([30 * i + w / 2, 20 * j + (i % 2 ? 10 : 0) + h / 2]);
  // Unwrapped: neighbours just past the tile edge resolve to the next hex, so the pattern repeats seamlessly.
  const id = (x, y) => centres.findIndex(([cx, cy]) => tileHex(w, h, cx - w / 2, cy - h / 2)(x + 0.5, y + 0.5));
  for (let y = 0; y < 20; y++)
    for (let x = 0; x < 60; x++) {
      img.set(x, y, C.paper.base);
      const edge = id(x, y) !== id(x + 1, y) || id(x, y) !== id(x, y + 1);
      if (edge && (x + y) % 6 < 4) img.set(x, y, C.fog.base);
    }
  return img;
}

/* ---------- sparkles, ribbon tails ---------- */

function sparkle(ramp) {
  const img = new Img(9, 9);
  const m = mask(9, 9, (x, y) => (Math.abs(x - 4.5) < 1 && Math.abs(y - 4.5) < 3.5) || (Math.abs(y - 4.5) < 1 && Math.abs(x - 4.5) < 3.5));
  paint(img, m, ramp.light);
  img.set(4, 4, C.white.light);
  paint(img, rim(m), C.ink);
  return img;
}

function bannerTail(side) {
  const w = 10;
  const h = 18;
  const img = new Img(w + 2, h + 2);
  const m = mask(img.w, img.h, (x, y) => {
    if (x < 1 || x > w + 1 || y < 1 || y > h + 1) return false;
    const notch = 4 - Math.abs(y - (h / 2 + 1)) / 2;
    return side === "l" ? x - 1 > notch : w + 1 - x > notch;
  });
  paint(img, m, C.leather.base);
  paint(img, new Set([...m].filter((k) => +k.split(",")[1] <= 2)), C.leather.light);
  paint(img, new Set([...m].filter((k) => +k.split(",")[1] >= h - 2)), C.leather.shade);
  paint(img, rim(m), C.ink);
  return img;
}

/* ---------- icons: 12-pixel glyphs on a 16-pixel canvas, ink rim added here ---------- */

function icon(rows, pal, { outline = true, size = 16 } = {}) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const img = new Img(size, size);
  const ox = Math.floor((size - w) / 2);
  const oy = Math.floor((size - h) / 2);
  const m = new Set();
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      const hex = ch === "K" ? C.ink : pal[ch];
      if (!hex) throw new Error(`no colour for ${ch}`);
      img.set(ox + x, oy + y, hex);
      m.add(key(ox + x, oy + y));
    }),
  );
  if (outline) for (const [x, y] of pts(rim(m))) if (!m.has(key(x, y))) img.set(x, y, C.ink);
  return { img, m };
}
const ramp3 = (r, s = "") => ({ [s ? s[0] : "L"]: r.light, [s ? s[1] : "B"]: r.base, [s ? s[2] : "S"]: r.shade });

function procIcon(draw) {
  const img = new Img(16, 16);
  const m = draw(img);
  paint(img, minus(rim(m), m), C.ink);
  return { img, m };
}

const icons = {
  journal: icon(
    [
      ".SLLLLLLLLL.",
      ".SLBBBBBBBB.",
      ".SLBBBlBBBB.",
      ".SLBBlbbBBB.",
      ".SLBBBbBBBB.",
      ".SLBBBBBBBB.",
      ".SLBBBBBBBB.",
      ".SLBBBBBBBB.",
      ".SPPPPPPPPP.",
      ".SpppppppbP.",
      ".SSSSSSSbSS.",
      "........b...",
    ],
    { ...ramp3(C.leather), ...ramp3(C.action, "lbs"), P: C.paper.light, p: C.paper.shade },
  ),
  binoculars: icon(
    [
      ".BLB....BLB.",
      ".BLB....BLB.",
      "BBBBB..BBBBB",
      "BLBBBSSBLBBB",
      "BBBBBSSBBBBB",
      "SbbbS..SbbbS",
      "blWbb..blWbb",
      "bbbbs..bbbbs",
      "sbbss..sbbss",
      ".sss....sss.",
    ],
    { ...ramp3(T.role.engineer), ...ramp3(C.info, "lbs"), W: C.white.light },
  ),
  walk: icon(
    [
      "...LLLL.....",
      "...LBBB.....",
      "...LBBB.....",
      "...LBBS.....",
      "...LBBBBB...",
      "KK.LBBBBBB..",
      "...LBBBBBBB.",
      "KK.BBBBBBBS.",
      "...PPPPPPPP.",
      "...pppppppp.",
    ],
    { ...ramp3(T.role.engineer), P: C.paper.light, p: C.paper.shade },
  ),
  satchel: icon(
    [
      "...SSSSSS...",
      "..S......S..",
      "..S......S..",
      ".LLLLLLLLLL.",
      ".LBBBBBBBBS.",
      ".LBBBllBBBS.",
      ".SSSSllSSSS.",
      ".LBBBBBBBBS.",
      ".LBBBBBBBBS.",
      ".LBBBBBBBBS.",
      ".SSSSSSSSSS.",
    ],
    { ...ramp3({ light: "#c0813d", base: "#985921", shade: "#743832" }), l: C.action.light },
  ),
  offline: icon(
    [
      "R...R....BB.",
      ".R.R.....BB.",
      "..R...BB.BB.",
      ".R.R..BB.BB.",
      "R...R.BB.BB.",
      "...BB.BB.BB.",
      "BB.BB.BB.BB.",
      "BB.BB.BB.BB.",
      "SS.SS.SS.SS.",
    ],
    { ...ramp3(C.offline), R: C.alert.base },
  ),
  close: icon(
    [
      "KK......KK",
      "KKK....KKK",
      ".KKK..KKK.",
      "..KKKKKK..",
      "...KKKK...",
      "...KKKK...",
      "..KKKKKK..",
      ".KKK..KKK.",
      "KKK....KKK",
      "KK......KK",
    ],
    {},
    { outline: false },
  ),
  back: icon(
    [
      "....KK....",
      "...KK.....",
      "..KK......",
      ".KKKKKKKKK",
      "KKKKKKKKKK",
      ".KKKKKKKKK",
      "..KK......",
      "...KK.....",
      "....KK....",
    ],
    {},
    { outline: false },
  ),
  lamp: icon(
    [
      "...SSSS...",
      "..LllllS..",
      "..llllll..",
      "..SSSSSS..",
      "....LS....",
      "....LS....",
      "....LS....",
      "....LS....",
      "....LS....",
      "...LBBS...",
      "..LBBBBS..",
    ],
    { ...ramp3(T.role.engineer), l: C.action.light },
  ),
  flower: icon(
    [
      "...LLB...",
      "..LLBBB..",
      "LL.LBB.BB",
      "LLBllbBBB",
      ".LBlbbBS.",
      "LBBbbbSSS",
      "BB.BBS.SS",
      "..BBSSS..",
      "...BSS...",
    ],
    { ...ramp3(T.role.artist), l: C.action.light, b: C.action.base },
  ),
  question: icon(
    [
      "..LLLLB..",
      ".LLBBBBS.",
      ".LB...BS.",
      "......BS.",
      "....LBS..",
      "...LBS...",
      "...BS....",
      ".........",
      "...LB....",
      "...BS....",
    ],
    ramp3(C.magic),
  ),
  vest: icon(
    [
      "..LB....BS..",
      "..LB....BS..",
      ".LLBB..BBSS.",
      ".LBBBBBBBBS.",
      ".yyyyyyyyyy.",
      ".LBBBBBBBBS.",
      ".LBBBBBBBBS.",
      ".yyyyyyyyyy.",
      ".LBBBBBBBBS.",
      ".SSSSSSSSSS.",
    ],
    { ...ramp3({ light: P["orange-light"], base: P.orange, shade: P["orange-shade"] }), y: P["yellow-light"] },
  ),
  acorn: icon(
    [
      "....SS....",
      "..LLLLBB..",
      ".LLBBBBBS.",
      "SSSSSSSSSS",
      ".lllbbbbs.",
      ".lWlbbbbs.",
      ".llbbbbbs.",
      "..lbbbbs..",
      "...bbbs...",
      "....bs....",
    ],
    { ...ramp3(T.terrain.field), ...ramp3({ light: "#c0813d", base: "#985921", shade: "#743832" }, "lbs"), W: P["cream-light"] },
  ),
  star: procIcon((img) => {
    const m = mask(16, 16, (x, y) => Math.sqrt(Math.abs(x - 8)) + Math.sqrt(Math.abs(y - 8)) <= 2.65);
    tone(img, m, C.action, 8, 8, 0.18);
    img.set(6, 6, C.white.light);
    img.set(7, 6, C.white.light);
    return m;
  }),
  develop: procIcon((img) => {
    const a = mask(16, 16, (x, y) => Math.sqrt(Math.abs(x - 6.5)) + Math.sqrt(Math.abs(y - 8.5)) <= 2.4);
    const b = mask(16, 16, (x, y) => Math.sqrt(Math.abs(x - 12)) + Math.sqrt(Math.abs(y - 4)) <= 1.5);
    tone(img, a, C.magic, 6.5, 8.5, 0.18);
    tone(img, b, C.magic, 12, 4, 0.1);
    return union(a, b);
  }),
  pin: procIcon((img) => {
    const head = mask(16, 16, ellipse(8, 6, 4.6, 4.6));
    const tip = mask(16, 16, (x, y) => y > 8 && y < 14.5 && Math.abs(x - 8) <= (14.5 - y) * 0.55);
    const m = union(head, tip);
    tone(img, m, C.alert, 8, 7, 0.3);
    for (const [x, y] of [[7, 5], [8, 5], [7, 6], [8, 6]]) img.set(x, y, C.paper.light);
    return m;
  }),
  map: procIcon((img) => {
    const top = mask(16, 16, tileHex(14, 7, 1, 6));
    let side = new Set();
    for (let k = 1; k <= 2; k++) side = union(side, shift(top, 0, k));
    side = minus(side, top);
    paint(img, side, T.terrain.grass.shade);
    paint(img, top, T.terrain.grass.base);
    paint(img, new Set([...top].filter((k) => ellipse(6, 8.5, 3.5, 1.8)(...k.split(",").map((n) => +n + 0.5)))), T.terrain.grass.light);
    const head = mask(16, 16, ellipse(10, 3.5, 2.6, 2.6));
    const tip = mask(16, 16, (x, y) => y > 4 && y < 9 && Math.abs(x - 10) <= (9 - y) * 0.45);
    const pin = union(head, tip);
    tone(img, pin, C.alert, 10, 4, 0.3);
    img.set(9, 3, C.paper.light);
    const all = union(top, side, pin);
    paint(img, minus(rim(pin), all), C.ink);
    return all;
  }),
};

/* ---------- creature portraits from the hero renders ---------- */

async function creature(id, sizes) {
  const src = join(repo, "design/creatures/out", `${id}.png`);
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const bg = rgb(style.render.background);
  const near = (i) => Math.hypot(data[i] - bg[0], data[i + 1] - bg[1], data[i + 2] - bg[2]) <= 16;
  const seen = new Uint8Array(W * H);
  const queue = [];
  for (let x = 0; x < W; x++) queue.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) queue.push(y * W, y * W + W - 1);
  while (queue.length) {
    const p = queue.pop();
    if (seen[p] || !near(p * 4)) continue;
    seen[p] = 1;
    data[p * 4 + 3] = 0;
    const x = p % W;
    if (x > 0) queue.push(p - 1);
    if (x < W - 1) queue.push(p + 1);
    if (p >= W) queue.push(p - W);
    if (p < W * (H - 1)) queue.push(p + W);
  }
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let p = 0; p < W * H; p++)
    if (data[p * 4 + 3]) {
      const x = p % W;
      const y = Math.floor(p / W);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  for (const s of sizes) {
    const k = Math.min((s - 2) / bw, (s - 2) / bh);
    const tw = Math.max(1, Math.round(bw * k));
    const th = Math.max(1, Math.round(bh * k));
    const small = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: x0, top: y0, width: bw, height: bh })
      .resize({ width: tw, height: th, kernel: "lanczos3" })
      .png({ palette: true, colours: 20, dither: 0 })
      .toBuffer();
    const px = await sharp(small).ensureAlpha().raw().toBuffer();
    const img = new Img(s, s);
    const sil = new Img(s, s);
    const ox = Math.floor((s - tw) / 2);
    const oy = s - 1 - th;
    const m = new Set();
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++) {
        const i = (y * tw + x) * 4;
        if (px[i + 3] < 128) continue;
        const j = ((oy + y) * s + ox + x) * 4;
        img.d[j] = px[i];
        img.d[j + 1] = px[i + 1];
        img.d[j + 2] = px[i + 2];
        img.d[j + 3] = 255;
        m.add(key(ox + x, oy + y));
      }
    paint(img, rim(m), C.ink);
    paint(sil, m, C.silhouette);
    paint(sil, dashed(rim(m), 2, 2), C.ink);
    await img.save(`creature-${id}-${s}.png`);
    if (s === sizes[0]) await sil.save(`creature-${id}-${s}-silhouette.png`);
  }
}

/* ---------- build ---------- */

await mkdir(out, { recursive: true });
const jobs = [];
for (const [name, r] of Object.entries(T.terrain)) {
  if (name === "water") continue;
  const fog = name === "fog";
  jobs.push(plate(56, r, { fog }).save(`plate-${name}-56.png`));
  jobs.push(plate(80, r, { fog }).save(`plate-${name}-80.png`));
}
for (const state of ["up", "down", "off"]) {
  const r = state === "off" ? C.fog : C.action;
  jobs.push(tileButton(104, r, state).save(`interact-${state}.png`));
  jobs.push(tileButton(64, r, state).save(`tile-btn-${state}.png`));
}
jobs.push(loaderHex(true).save("loader-full.png"), loaderHex(false).save("loader-empty.png"));
jobs.push(stamp(88, C.stamp).save("stamp.png"), stamp(88, C.magic.shade).save("stamp-magic.png"));
jobs.push(ring(36, C.action.light).save("ring.png"));
for (const [name, r] of Object.entries(T.tier)) {
  jobs.push(gem(10, 12, r).save(`gem-${name}-sm.png`));
  jobs.push(gem(20, 24, r, { bevel: 3 }).save(`gem-${name}-md.png`));
  jobs.push(sparkle(r).save(`sparkle-${name}.png`));
}
jobs.push(gem(24, 28, C.action, { bevel: 3 }).save("gem-level.png"));
jobs.push(marker().save("marker.png"));
jobs.push(sparkle(C.action).save("sparkle-action.png"));
jobs.push(badge(T.role.engineer, icons.lamp).save("badge-street-furniture.png"));
jobs.push(badge(T.role.naturalist, icons.flower).save("badge-flower-plant.png"));
jobs.push(badge(T.role.wanderer, icons.question).save("badge-oddity.png"));
jobs.push(bannerTail("l").save("banner-tail-l.png"), bannerTail("r").save("banner-tail-r.png"));
jobs.push(gemSlot().save("badge-empty.png"), hexPaper().save("hex-paper.png"));
for (const [name, { img }] of Object.entries(icons)) jobs.push(img.save(`icon-${name}.png`));
await Promise.all(jobs);

// Every hero render in design/creatures/out, named from its module's meta (read as text, never imported).
const renders = (await readdir(join(repo, "design/creatures/out"))).filter((f) => /^[a-z-]+\.png$/.test(f) && !f.endsWith("-sheet.png") && !f.startsWith("player"));
const roster = [];
for (const file of renders.sort()) {
  const id = file.replace(".png", "");
  const src = await readFile(join(repo, "design/creatures/src", `${id}.mjs`), "utf8").catch(() => "");
  const field = (f) => src.match(new RegExp(`${f}:\\s*"([^"]+)"`))?.[1] ?? "";
  await creature(id, [48, 64]);
  roster.push({ id, name: field("name") || id, family: field("family") });
}
await writeFile(join(out, "creatures.json"), JSON.stringify(roster, null, 2) + "\n");

const sheet = join(repo, "design/creatures/out/player-sprites.png");
const idle = JSON.parse(await readFile(join(repo, "design/creatures/out/player-sprites.json"), "utf8")).clips.idle.frames[0][0];
await sharp(sheet).extract({ left: idle.x, top: idle.y, width: idle.w, height: idle.h }).png().toFile(join(out, "player-idle-s.png"));

const map = join(repo, ".sandboxes/map-tiles/design/map/out/preview.png");
try {
  await access(map);
  await copyFile(map, join(out, "map-preview.png"));
} catch {
  console.warn("map preview not found; keeping the existing kit/assets/map-preview.png");
}
console.log(`wrote ${out}`);
