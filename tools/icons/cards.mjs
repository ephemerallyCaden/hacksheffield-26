import { readModel } from "../creatures/model.mjs";
import { decodePng, encodeRgbaPng, hexBytes } from "../creatures/png.mjs";
import { renderHero } from "../creatures/render.mjs";

// A card sprite is the creature's hero shot (the same camera and lighting as `creatures:build`), cut out onto a
// clear background, cropped to the creature, scaled to fit the card and ringed with the house ink outline.

const HERO = 1024; // rendered at twice the hero size, then scaled down, for clean edges

/**
 * The hero render over black and over white: their difference is how much background shows through each pixel,
 * which gives exact alpha for the renderer's box-filtered edges.
 */
function cutOut(model, style) {
  const on = (background) => decodePng(renderHero(model, { ...style, render: { ...style.render, hero: HERO, background } })).rgb;
  const [black, white] = [on("#000000"), on("#ffffff")];
  const rgba = new Float32Array(HERO * HERO * 4); // premultiplied
  for (let at = 0; at < HERO * HERO; at++) {
    let through = 0;
    for (let c = 0; c < 3; c++) through += white[at * 3 + c] - black[at * 3 + c];
    const alpha = Math.min(1, Math.max(0, 1 - through / (3 * 255)));
    for (let c = 0; c < 3; c++) rgba[at * 4 + c] = black[at * 3 + c] / 255;
    rgba[at * 4 + 3] = alpha;
  }
  return rgba;
}

function opaqueBounds(rgba, width, height) {
  const b = { x0: width, y0: height, x1: 0, y1: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] <= 0) continue;
      [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, x), Math.min(b.y0, y), Math.max(b.x1, x + 1), Math.max(b.y1, y + 1)];
    }
  }
  return b;
}

/** Area-averages the `w` × `h` source window at (x0, y0) of `src` (premultiplied, `stride` px wide) down by `scale`. */
function shrink(src, stride, x0, y0, w, h, scale) {
  const [dw, dh] = [Math.ceil(w * scale), Math.ceil(h * scale)];
  const weights = (length, out) =>
    Array.from({ length: out }, (_, d) => {
      const [from, to] = [d / scale, (d + 1) / scale];
      const taps = [];
      for (let s = Math.floor(from); s < Math.min(length, Math.ceil(to)); s++) taps.push([s, Math.min(to, s + 1) - Math.max(from, s)]);
      const total = taps.reduce((sum, [, wt]) => sum + wt, 0) || 1;
      return taps.map(([s, wt]) => [s, wt / total]);
    });
  const [across, down] = [weights(w, dw), weights(h, dh)];
  const rows = new Float32Array(dw * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < dw; x++) {
      for (const [s, wt] of across[x]) for (let c = 0; c < 4; c++) rows[(y * dw + x) * 4 + c] += wt * src[((y0 + y) * stride + x0 + s) * 4 + c];
    }
  }
  const out = new Float32Array(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      for (const [s, wt] of down[y]) for (let c = 0; c < 4; c++) out[(y * dw + x) * 4 + c] += wt * rows[(s * dw + x) * 4 + c];
    }
  }
  return { width: dw, height: dh, rgba: out };
}

/**
 * The card sprite for the GLB `glb`, as PNG bytes: `size` px square, the creature `fill` of the card at its larger
 * side, centred across, standing `base` of the card above the bottom edge, with an `outline` px ink ring.
 */
export async function cardSprite(glb, style, { size = 256, fill = 0.86, base = 0.06, outline = 3 } = {}) {
  const model = await readModel(glb);
  const hero = cutOut(model, style);
  const b = opaqueBounds(hero, HERO, HERO);
  const [w, h] = [b.x1 - b.x0, b.y1 - b.y0];
  const scale = (size * fill - 2 * outline) / Math.max(w, h);
  const small = shrink(hero, HERO, b.x0, b.y0, w, h, scale);
  const left = Math.round((size - small.width) / 2);
  const top = Math.round(size * (1 - base) - outline - small.height);

  const card = new Float32Array(size * size * 4);
  for (let y = 0; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) card.set(small.rgba.subarray((y * small.width + x) * 4, (y * small.width + x) * 4 + 4), ((top + y) * size + left + x) * 4);
  }
  const solid = (x, y) => x >= 0 && y >= 0 && x < size && y < size && card[(y * size + x) * 4 + 3] >= 0.25;
  const ink = hexBytes(style.palette[style.outline.color]).map((c) => c / 255);
  const bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      let ringed = false;
      for (let dy = -outline; dy <= outline && !ringed; dy++) {
        for (let dx = -outline; dx <= outline && !ringed; dx++) if (dx * dx + dy * dy <= outline * outline + 1 && solid(x + dx, y + dy)) ringed = true;
      }
      const a = card[at + 3];
      // The creature over its ink ring: premultiplied "over".
      const under = ringed ? 1 - a : 0;
      const alpha = a + under;
      if (alpha <= 0) continue;
      for (let c = 0; c < 3; c++) bytes[at + c] = Math.round((255 * (card[at + c] + under * ink[c])) / alpha);
      bytes[at + 3] = Math.round(255 * alpha);
    }
  }
  return encodeRgbaPng(size, size, bytes);
}
