import { createIcon, ellipse, hex, intersect, minus, poly, rect, rotate, stroke, union } from "./pixels.mjs";

// Placeholder cosmetics (#237), drawn in code until the art owner draws them. Each one is drawn on the player sprite's
// idle frame facing the camera (direction `s`, frame 0 of mobile/assets/sprites/player-sprites.json), at its size and
// with its anchor, so laid over the player a hat sits on the head, an outfit on the body and an accessory at the chest.
// Coordinates are that frame's pixels. Drawn by itself (`worn: false`, the shop's item icons, #440), an outfit closes
// the gaps the player's head and body leave in it. Like the player's frames (#241) they're smooth, with no baked ink: drawn
// `supersample`× larger and averaged down. Ramps are style.json's, and the map's as `map-<ramp>`.

/**
 * The pixel of a cosmetic's frame that stands on the player's point: the idle frame's anchor in the frame as rendered,
 * before the sheet is packed (#365), so the map lays a cosmetic over any packed frame by its anchor (#235).
 */
export const ANCHOR = [64, 104];

/** The player's head (hair and face) in the idle frame, which an outfit leaves uncovered. */
const HEAD = union(
  ellipse(63.5, 52, 26.5, 22),
  poly([[38, 60], [89, 60], [85, 68], [84, 71], [80, 73], [77.5, 74.5], [78.5, 78.5], [76, 80], [76, 82.5], [74, 84.5], [55.5, 84.5], [56, 79], [50, 75], [44, 71], [39, 66]]),
);
/** The player's hands at the ends of its arms. */
const HANDS = union(ellipse(42, 83, 4.5, 2.8), ellipse(85, 82.8, 4.5, 2.8));
/** The player's face plate in the idle frame, inside the hood (the avatars keep its colour, #439). */
export const FACE = ellipse(63.5, 68.5, 12, 9);
/** The jumper's hem in the idle frame: below it are the legs (which the avatars' bust leaves out, #439). */
export const HEM = 89;

/** `shape` and its mirror image about the frame's centre line, x = 64 (the anchor). */
const both = (shape) => union(shape, (x, y) => shape(128 - x, y));

export const COSMETICS = {
  // A green knitted beanie with a cream stripe, a ribbed turned-up cuff and a cream bobble.
  "weston-park-bobble-hat"({ fill, form }) {
    const crown = intersect(ellipse(63.5, 48, 25.5, 22), rect(0, 0, 128, 48));
    const knit = fill(crown, "green", { form: form({ light: 2, shade: 3 }) });
    fill(intersect(crown, rect(0, 35, 128, 38.5)), "cream", { form: knit });
    const cuff = stroke([[40.5, 47.5], [86.5, 47.5]], 4.8);
    const ribs = fill(cuff, "green", { form: form({ light: 1.5, shade: 2 }) });
    fill(intersect(cuff, union(...[42, 50, 58, 66, 74, 82].map((x) => rect(x, 0, x + 3, 128)))), "green-light", { form: ribs, tone: "base" });
    fill(ellipse(63.5, 24.5, 6.5, 6), "cream", { form: form({ shading: "sphere" }) });
  },

  // A navy museum attendant's peaked cap with a gold band and a gold hex badge.
  "curators-cap"({ fill, form }) {
    const top = ellipse(63.5, 37, 28, 8.5);
    const sides = poly([[36, 37], [91, 37], [86.5, 50], [40.5, 50]]);
    const cap = fill(union(top, sides), "navy", { form: form({ light: 2, shade: 2.5 }) });
    fill(rect(40, 44.5, 87, 49.5), "yellow", { form: cap });
    fill(intersect(ellipse(63.5, 50, 25, 6.5), rect(0, 50, 128, 128)), { light: "navy", base: "navy-shade", shade: "wire" }, { form: form({ light: 1, shade: 1.5 }) });
    fill(hex(63.5, 40, 3.8, 4.3), "yellow", { form: form({ shading: "sphere" }) });
  },

  // A brown tweed flat cap, low and wide, with a short peak and a button on top.
  "kelham-flat-cap"({ fill, form }) {
    const crown = union(ellipse(63.5, 42, 28, 8.5), poly([[35.5, 42], [91.5, 42], [84.5, 50], [42.5, 50]]));
    fill(crown, "map-town-roof", { form: form({ light: 2, shade: 3 }) });
    fill(intersect(ellipse(63.5, 49.5, 19.5, 5.5), rect(0, 49, 128, 128)), "map-town-roof", { form: form({ light: 1.5, shade: 2 }) });
    fill(ellipse(63.5, 35.5, 2.6, 1.8), "map-town-roof", { form: form({ shading: "sphere" }) });
  },

  // A sandstone gargoyle hood: the face shows through its open mouth, two blunt horns and two round eyes on top.
  "gargoyle-hood"({ fill, form }) {
    const opening = ellipse(64, 72, 14, 15.5);
    const outer = union(ellipse(63.5, 55, 30.5, 26), poly([[34, 58], [93, 58], [93.5, 76.5], [33.5, 76.5]]), stroke([[37, 76.5], [90, 76.5]], 3.5));
    fill(both(stroke([[47.5, 36], [43, 27.5], [44.5, 22]], 3.6)), "map-rock", { form: form({ light: 1.5, shade: 1.5 }) });
    const hood = fill(minus(outer, opening), "map-cobble", { form: form({ light: 2, shade: 3 }) });
    fill(intersect(outer, minus(ellipse(64, 71.5, 17, 18.5), opening)), "map-cobble", { form: hood, tone: "shade" });
    fill(both(ellipse(55, 46, 4.4, 4.8)), "cream", { form: form({ shading: "sphere" }) });
    fill(both(ellipse(55.8, 47, 2, 2.4)), "navy", { form: form(), tone: "shade" });
  },

  // A long white lab coat over the body and arms, open at the neck, with a sky button and an aqua diamond on its pocket.
  // By itself its neck opens in a V from the collar.
  "diamond-lab-coat"({ fill, form, worn }) {
    const torso = poly([[44, 72], [84, 72], [89, 100.5], [39, 100.5]]);
    const sleeves = union(stroke([[45, 74], [42, 79.5]], 4.6), stroke([[83, 74], [85.5, 79.5]], 4.6));
    const neck = worn ? [HEAD, HANDS, poly([[56.5, 84], [72, 84], [64.5, 92]])] : [poly([[56, 72], [73, 72], [64.5, 86]])];
    const coat = minus(union(torso, sleeves), ...neck);
    fill(intersect(coat, rect(0, 0, 64.5, 128)), "white", { form: form({ light: 2, shade: 2.5 }) });
    fill(intersect(coat, rect(64.5, 0, 128, 128)), "white", { form: form({ light: 2, shade: 2.5 }) });
    fill(ellipse(67, 95, 1.6), "sky", { form: form({ shading: "sphere" }) });
    fill(poly([[53.5, 85.5], [57, 89], [53.5, 92.5], [50, 89]]), "aqua", { form: form({ light: 1, shade: 1 }) });
  },

  // A cape of stained-glass panes over the shoulders, open at the front, fastened by a gold chain and clasp. By itself
  // it lies flat, every pane showing, round its neck hole.
  "stained-glass-cape"({ fill, form, worn }) {
    const gaps = worn ? [HEAD, poly([[53, 84], [76, 84], [78.5, 101], [49.5, 101]])] : [ellipse(64, 68, 10, 6)];
    const cape = minus(poly([[42, 68], [86, 68], [97.5, 101], [30.5, 101]]), ...gaps);
    const panes = [
      [poly([[0, 0], [64, 0], [64, 79], [0, 83]]), "red"],
      [poly([[0, 83], [64, 79], [64, 128], [0, 128]]), "sky"],
      [poly([[0, 92], [44, 89], [36, 128], [0, 128]]), "yellow"],
      [poly([[44, 89], [64, 87], [64, 128], [36, 128]]), "purple"],
      [poly([[64, 0], [128, 0], [128, 83], [64, 79]]), "green"],
      [poly([[64, 79], [128, 83], [128, 128], [64, 128]]), "purple"],
      [poly([[84, 89], [128, 92], [128, 128], [92, 128]]), "red"],
      [poly([[64, 87], [84, 89], [92, 128], [64, 128]]), "sky"],
    ];
    for (const [pane, hue] of panes) fill(intersect(cape, pane), hue, { form: form({ light: 1.5, shade: 1.5 }) });
    fill(stroke([[54, 85.5], [75, 85.5]], 1.1), "yellow", { form: form(), tone: "base" });
    fill(ellipse(64.5, 86, 2.8), "yellow", { form: form({ shading: "sphere" }) });
  },

  // An oval gold brooch at the chest, a green fern frond pressed in its cream field.
  "pressed-fern-brooch"({ fill, form }) {
    const [cx, cy] = [57, 89];
    fill(ellipse(cx, cy, 5.6, 6.6), "yellow", { form: form({ shading: "sphere" }) });
    fill(ellipse(cx, cy, 4, 5), "cream", { form: form({ flip: true }) });
    const leaflets = [0, 1, 2].map((i) => {
      const [y, r] = [cy + 2 - i * 2.2, 1.9 - i * 0.35];
      return union(rotate(ellipse(cx - r, y, r, 0.85), cx, y, 35), rotate(ellipse(cx + r, y, r, 0.85), cx, y, -35));
    });
    fill(union(stroke([[cx, cy + 4], [cx, cy - 3.6]], 0.7), ...leaflets), "green", { form: form({ light: 0.5, shade: 0.5 }) });
  },

  // A gold bell on a red bow at the chest.
  "bell-charm"({ fill, form }) {
    const [cx, top] = [64.5, 87.5];
    fill(both(rotate(ellipse(cx - 2.6, top - 1, 2.5, 1.6), cx, top - 1, -15)), "red", { form: form({ light: 0.5, shade: 1 }) });
    const bell = union(ellipse(cx, top + 2.6, 3.4, 3), poly([[cx - 3.4, top + 2.6], [cx + 3.4, top + 2.6], [cx + 5.2, top + 7.6], [cx - 5.2, top + 7.6]]), ellipse(cx, top + 7.6, 5.4, 1.4));
    fill(bell, "yellow", { form: form({ light: 1.5, shade: 1.5 }) });
    fill(ellipse(cx, top + 9.2, 1.5), "orange", { form: form({ shading: "sphere" }) });
    fill(ellipse(cx, top - 0.8, 1.2), "red", { form: form(), tone: "shade" });
  },
};

/** RGBA pixels `k`× smaller, each the alpha-weighted mean of a `k` × `k` block. */
function downsample(rgba, size, k) {
  const out = size / k;
  const pixels = new Uint8Array(out * out * 4);
  for (let y = 0; y < out; y++) {
    for (let x = 0; x < out; x++) {
      const sum = [0, 0, 0, 0];
      for (let dy = 0; dy < k; dy++) {
        for (let dx = 0; dx < k; dx++) {
          const at = ((y * k + dy) * size + x * k + dx) * 4;
          const alpha = rgba[at + 3];
          for (let c = 0; c < 3; c++) sum[c] += rgba[at + c] * alpha;
          sum[3] += alpha;
        }
      }
      if (sum[3]) pixels.set([...sum.slice(0, 3).map((s) => Math.round(s / sum[3])), Math.round(sum[3] / (k * k))], (y * out + x) * 4);
    }
  }
  return pixels;
}

/** The player's frame as it is: its top left at the sprite's, one sprite pixel a frame pixel. */
const FRAME = { x: 0, y: 0, scale: 1 };

/**
 * A cosmetic's `size` × `size` RGBA sprite: `design({ fill, form, worn })` paints it in frame pixels with the icon
 * canvas's `fill` and `form` (rim depths in frame pixels too), drawn `supersample`× larger with no ink and averaged
 * down. `view` frames it: frame point (`x`, `y`) is the sprite's top left, and a frame pixel spans `scale` sprite
 * pixels. `worn: false` draws the cosmetic by itself.
 */
export function drawCosmetic(palette, design, { size, supersample: k, view = FRAME, worn = true }) {
  const unit = k * view.scale;
  const icon = createIcon(palette, size * k, { ink: false });
  const form = ({ light = 1, shade = 1, ...rest } = {}) => icon.form({ ...rest, light: light * unit, shade: shade * unit });
  const fill = (shape, ramp, { form: id = form(), ...rest } = {}) =>
    icon.fill((x, y) => shape(view.x + x / unit, view.y + y / unit), ramp, { form: id, ...rest });
  design({ fill, form, worn });
  return downsample(icon.render(), size * k, k);
}
