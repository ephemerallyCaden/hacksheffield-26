// Pixel assets for the journal-* and progress-* screen mockups, drawn the way design/ui/tools/make-assets.mjs draws the kit:
// 1 image pixel = 1 art pixel, shown at 2 dp. Run from the repo root: node design/screens/journal-assets/make.mjs
import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const out = dirname(fileURLToPath(import.meta.url));
const repo = join(out, "..", "..", "..");
const T = JSON.parse(await readFile(join(repo, "design/ui/tokens.json"), "utf8"));
const style = JSON.parse(await readFile(join(repo, "design/creatures/style.json"), "utf8"));
const C = T.color;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  set(x, y, hex) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d.set([...rgb(hex), 255], i);
  }
  async save(name) {
    const png = await sharp(Buffer.from(this.d.buffer), { raw: { width: this.w, height: this.h, channels: 4 } }).png().toBuffer();
    await writeFile(join(out, name), png);
  }
}
const key = (x, y) => `${x},${y}`;
const pts = (m) => [...m].map((k) => k.split(",").map(Number));
const mask = (w, h, inside) => {
  const m = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x + 0.5, y + 0.5)) m.add(key(x, y));
  return m;
};
const sub = (m, f) => new Set([...m].filter((k) => f(...k.split(",").map(Number))));
const minus = (a, b) => new Set([...a].filter((k) => !b.has(k)));
const paint = (img, m, hex) => pts(m).forEach(([x, y]) => img.set(x, y, hex));
function rim(m) {
  const r = new Set();
  for (const [x, y] of pts(m))
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!m.has(key(x + dx, y + dy))) r.add(key(x + dx, y + dy));
  return r;
}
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
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]])
        if (left.has(key(x + dx, y + dy))) {
          left.delete(key(x + dx, y + dy));
          queue.push([x + dx, y + dy, d + 1]);
        }
    }
  }
  return keep;
}
const tileHex = (w, h, ox = 0, oy = 0) => (x, y) => {
  const dy = Math.abs(y - oy - h / 2);
  return dy <= h / 2 && Math.abs(x - ox - w / 2) <= w / 2 - (w / 4) * (dy / (h / 2));
};
const gemHex = (w, h, ox = 0, oy = 0) => (x, y) => {
  const dx = Math.abs(x - ox - w / 2);
  return dx <= w / 2 && Math.abs(y - oy - h / 2) <= h / 2 - (w / 4) * (dx / (w / 2));
};

// A creature portrait at any size, from its hero render: the same cut-out, palette and ink rim as the kit's 48 and 64.
async function creature(id, s) {
  const { data, info } = await sharp(join(repo, "design/creatures/out", `${id}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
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
  let [x0, y0, x1, y1] = [W, H, 0, 0];
  for (let p = 0; p < W * H; p++)
    if (data[p * 4 + 3]) {
      const [x, y] = [p % W, Math.floor(p / W)];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
  const [bw, bh] = [x1 - x0 + 1, y1 - y0 + 1];
  const k = Math.min((s - 2) / bw, (s - 2) / bh);
  const [tw, th] = [Math.round(bw * k), Math.round(bh * k)];
  const small = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: x0, top: y0, width: bw, height: bh })
    .resize({ width: tw, height: th, kernel: "lanczos3" })
    .png({ palette: true, colours: 24, dither: 0 })
    .toBuffer();
  const px = await sharp(small).ensureAlpha().raw().toBuffer();
  const img = new Img(s, s);
  const [ox, oy] = [Math.floor((s - tw) / 2), s - 1 - th];
  const m = new Set();
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const i = (y * tw + x) * 4;
      if (px[i + 3] < 128) continue;
      img.d.set([px[i], px[i + 1], px[i + 2], 255], ((oy + y) * s + ox + x) * 4);
      m.add(key(ox + x, oy + y));
    }
  paint(img, rim(m), C.ink);
  await img.save(`creature-${id}-${s}.png`);
}

// Sun rays behind a celebration: hard-edged wedges in two stepped rings, no gradient.
async function burst(name, inner, outer) {
  const [w, h, cx, cy] = [206, 150, 103, 72];
  const img = new Img(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [dx, dy] = [x + 0.5 - cx, (y + 0.5 - cy) * 1.15];
      const r = Math.hypot(dx, dy);
      const wedge = Math.floor(((Math.atan2(dy, dx) / Math.PI + 1) * 18) / 2 + 0.25) % 2 === 0;
      if (wedge && r >= 22 && r < 62) img.set(x, y, inner);
      else if (wedge && r < 92) img.set(x, y, outer);
    }
  await img.save(name);
}

// A small tile pip for progress strips: one per Local, in its tier ramp; unmet is a dashed fog tile.
async function pip(name, ramp) {
  const [w, h] = [16, 8];
  const img = new Img(w + 2, h + 4);
  const top = mask(img.w, img.h, tileHex(w, h, 1, 1));
  const lip = minus(new Set(pts(top).map(([x, y]) => key(x, y + 2))), top);
  const all = new Set([...top, ...lip]);
  if (ramp) {
    paint(img, lip, ramp.shade);
    paint(img, top, ramp.base);
    paint(img, sub(top, (x, y) => y <= 3 && x <= 9), ramp.light);
    paint(img, rim(all), C.ink);
  } else {
    paint(img, top, C.fog.base);
    paint(img, dashed(rim(top), 2, 1), C.inkSoft);
  }
  await img.save(name);
}

// A gem in a role's ramp (a thing you found, coloured by its role), like the kit's tier gems.
async function gem(name, ramp, w = 20, h = 24) {
  const img = new Img(w + 2, h + 2);
  const outer = mask(img.w, img.h, gemHex(w, h, 1, 1));
  const inner = mask(img.w, img.h, gemHex(w - 4, h - 5, 3, 3.5));
  const [cx, cy] = [1 + w / 2, 1 + h / 2];
  for (const [x, y] of pts(minus(outer, inner))) {
    const a = (Math.atan2((y + 0.5 - cy) * (w / h), x + 0.5 - cx) * 180) / Math.PI;
    img.set(x, y, a < -30 || a > 150 ? ramp.light : ramp.shade);
  }
  paint(img, inner, ramp.base);
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]) img.set(Math.round(cx - w * 0.22) + dx, Math.round(cy - h * 0.2) + dy, ramp.light);
  paint(img, rim(outer), C.ink);
  await img.save(name);
}

// A chunky right arrow for "before → after".
async function arrow(name, ramp) {
  const img = new Img(12, 12);
  const m = mask(12, 12, (x, y) => (x > 1 && x < 6 && y > 4 && y < 8) || (x >= 5.5 && x < 11 && Math.abs(y - 6) < 11 - x - 0.5 + 0.01));
  paint(img, m, ramp.base);
  paint(img, sub(m, (x, y) => y <= 5), ramp.light);
  paint(img, rim(m), C.ink);
  await img.save(name);
}

await Promise.all([
  creature("rubber-duck", 96),
  creature("potted-plant", 96),
  burst("burst-paper.png", C.action.light, C.paper.light),
  ...Object.entries(T.tier).map(([t, ramp]) => pip(`pip-${t}.png`, ramp)),
  pip("pip-unmet.png", null),
  ...Object.entries(T.role).map(([r, ramp]) => gem(`gem-${r}.png`, ramp)),
  arrow("arrow.png", C.action),
]);
console.log("wrote", out);
