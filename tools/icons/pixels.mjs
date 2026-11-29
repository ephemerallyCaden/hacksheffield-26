import { hexBytes } from "../creatures/png.mjs";

// A tiny pixel-art canvas for the 32 px icons. Shapes are sampled at pixel centres, so edges are crisp. Each fill
// belongs to a form, and a form is shaded in three tones of its ramp (`<hue>-light`, `<hue>`, `<hue>-shade`) the way
// `kit.tone` shades a creature: the key light is upper right, so top and right edges take the light tone and bottom
// and left edges the shade tone. An ink outline goes round the silhouette, and round any form that asks for one.

const TONES = { light: "-light", base: "", shade: "-shade" };

// Shapes: predicates over continuous canvas coordinates (a pixel spans [x, x + 1)).
export const ellipse = (cx, cy, rx, ry = rx) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
export const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
export const ring = (cx, cy, rOut, rIn) => minus(ellipse(cx, cy, rOut), ellipse(cx, cy, rIn));
export const union = (...shapes) => (x, y) => shapes.some((s) => s(x, y));
export const minus = (shape, ...holes) => (x, y) => shape(x, y) && !holes.some((h) => h(x, y));
export const intersect = (...shapes) => (x, y) => shapes.every((s) => s(x, y));

/** A polygon, by the even-odd rule. */
export function poly(points) {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}

/** A thick stroke through `points`, `r` from its centre line, with round ends and joints. */
export function stroke(points, r) {
  return (x, y) => {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      const [dx, dy] = [bx - ax, by - ay];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= r * r) return true;
    }
    return points.length === 1 && (x - points[0][0]) ** 2 + (y - points[0][1]) ** 2 <= r * r;
  };
}

/** A pointy-top hexagon centred on (cx, cy), `rx` to the side edges and `ry` to the top and bottom points. */
export function hex(cx, cy, rx, ry) {
  return poly([
    [cx, cy - ry],
    [cx + rx, cy - ry / 2],
    [cx + rx, cy + ry / 2],
    [cx, cy + ry],
    [cx - rx, cy + ry / 2],
    [cx - rx, cy - ry / 2],
  ]);
}

/** `shape` turned by `degrees` (clockwise on screen) about (cx, cy). */
export function rotate(shape, cx, cy, degrees) {
  const a = (-degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return (x, y) => shape(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c);
}

/**
 * A blank `size` × `size` icon. `form(options)` starts a shading group and returns its id; `fill(shape, ramp, opts)`
 * paints over whatever is there. `render()` returns the RGBA pixels. `ink: false` leaves out every ink outline.
 */
export function createIcon(palette, size = 32, { ink: inked = true } = {}) {
  const n = size * size;
  const formOf = new Int16Array(n).fill(-1);
  const paint = new Array(n).fill(null);
  const forms = [];
  const ink = hexBytes(palette.ink);

  const colour = (name) => {
    if (!(name in palette)) throw new Error(`the palette has no ${name}`);
    return hexBytes(palette[name]);
  };

  /**
   * Starts a form. `shading`: "rim" (edges toned, `light` and `shade` px deep), "sphere" or "flat"; `flip` swaps
   * the rim's tones for a dished or inset form; `outline` inks its edge over the forms beneath.
   */
  function form({ shading = "rim", light = 2, shade = 2, outline = false, flip = false, key = [0.45, -0.65, 0.6] } = {}) {
    forms.push({ shading, light, shade, outline, flip, key });
    return forms.length - 1;
  }

  /**
   * Paints `shape` in `ramp` (a palette hue, or `{ light, base, shade }` palette names), toned by form `form`
   * (default: a new rim form). `tone` fixes the tone ("light", "base", "shade"), or `colour` a single palette
   * colour; `form: null` with `colour` paints without a form.
   */
  function fill(shape, ramp, { form: id = form(), tone, colour: fixed } = {}) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!shape(x + 0.5, y + 0.5)) continue;
        const at = y * size + x;
        formOf[at] = id ?? -2;
        paint[at] = { ramp, tone, fixed };
      }
    }
    return id;
  }

  const inForm = (id, x, y) => x >= 0 && y >= 0 && x < size && y < size && formOf[y * size + x] === id;
  const filled = (x, y) => x >= 0 && y >= 0 && x < size && y < size && formOf[y * size + x] !== -1;

  /** Each form's pixel tones. */
  function tones() {
    const tone = new Array(n).fill("base");
    const boxes = forms.map(() => ({ x0: size, y0: size, x1: -1, y1: -1 }));
    for (let at = 0; at < n; at++) {
      const id = formOf[at];
      if (id < 0) continue;
      const [x, y] = [at % size, Math.floor(at / size)];
      const b = boxes[id];
      [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, x), Math.min(b.y0, y), Math.max(b.x1, x), Math.max(b.y1, y)];
    }
    for (let at = 0; at < n; at++) {
      const id = formOf[at];
      if (id < 0) continue;
      const f = forms[id];
      const [x, y] = [at % size, Math.floor(at / size)];
      if (f.shading === "flat") continue;
      if (f.shading === "sphere") {
        const b = boxes[id];
        const [cx, cy] = [(b.x0 + b.x1 + 1) / 2, (b.y0 + b.y1 + 1) / 2];
        const [rx, ry] = [(b.x1 - b.x0 + 1) / 2, (b.y1 - b.y0 + 1) / 2];
        const [u, v] = [(x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry];
        const nz = Math.sqrt(Math.max(0, 1 - u * u - v * v));
        const [kx, ky, kz] = f.key;
        const d = (u * kx + v * ky + nz * kz) / Math.hypot(kx, ky, kz);
        tone[at] = d > 0.8 ? "light" : d < 0.2 ? "shade" : "base";
        continue;
      }
      const reach = (dx, dy, max) => {
        for (let k = 1; k <= max; k++) if (!inForm(id, x + dx * k, y + dy * k)) return k;
        return Infinity;
      };
      const lit = Math.min(reach(0, -1, f.light), reach(1, 0, f.light));
      const dark = Math.min(reach(0, 1, f.shade), reach(-1, 0, f.shade));
      if (lit < dark) tone[at] = f.flip ? "shade" : "light";
      else if (dark < lit) tone[at] = f.flip ? "light" : "shade";
    }
    // Stair-stepped edges leave lone tone pixels (noise, P3): each takes the tone most of its neighbours share.
    for (let pass = 0; pass < 2; pass++) {
      for (let at = 0; at < n; at++) {
        if (formOf[at] < 0 || paint[at].tone || paint[at].fixed) continue;
        const [x, y] = [at % size, Math.floor(at / size)];
        const count = { light: 0, base: 0, shade: 0 };
        let same = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const q = (y + dy) * size + x + dx;
            if ((!dx && !dy) || !inForm(formOf[at], x + dx, y + dy) || paint[q].ramp !== paint[at].ramp || paint[q].fixed) continue;
            const t = paint[q].tone ?? tone[q];
            if (t === tone[at]) same = true;
            count[t] += 1;
          }
        }
        if (!same) tone[at] = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
      }
    }
    return tone;
  }

  /** The finished icon as RGBA bytes. */
  function render() {
    const tone = tones();
    const rgba = new Uint8Array(n * 4);
    for (let at = 0; at < n; at++) {
      const p = paint[at];
      if (!p) continue;
      const step = p.tone ?? tone[at];
      const name = p.fixed ?? (typeof p.ramp === "string" ? `${p.ramp}${TONES[step]}` : p.ramp[step]);
      rgba.set([...colour(name), 255], at * 4);
    }
    if (!inked) return rgba;
    const inkAt = new Uint8Array(n);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const at = y * size + x;
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        if (!filled(x, y)) {
          if (near.some(([dx, dy]) => filled(x + dx, y + dy))) inkAt[at] = 1;
          continue;
        }
        // An outlined form inks the pixels of earlier (lower) forms that touch it.
        const own = formOf[at];
        if (near.some(([dx, dy]) => {
          const other = filled(x + dx, y + dy) ? formOf[(y + dy) * size + x + dx] : -1;
          return other > own && forms[other]?.outline;
        })) inkAt[at] = 1;
      }
    }
    for (let at = 0; at < n; at++) if (inkAt[at]) rgba.set([...ink, 255], at * 4);
    // A pixel the ink cut off from its own colour takes the colour most of its form's neighbours have.
    const key = (at) => rgba.subarray(at * 4, at * 4 + 4).join();
    const inkKey = [...ink, 255].join();
    for (let at = 0; at < n; at++) {
      if (!rgba[at * 4 + 3] || inkAt[at] || formOf[at] < 0) continue;
      const [x, y] = [at % size, Math.floor(at / size)];
      const count = new Map();
      let alone = true;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || !inForm(formOf[at], x + dx, y + dy)) continue;
          const q = (y + dy) * size + x + dx;
          if (key(q) === key(at)) alone = false;
          if (key(q) !== inkKey) count.set(key(q), (count.get(key(q)) ?? 0) + 1);
        }
      }
      if (alone && count.size) rgba.set([...count].sort((a, b) => b[1] - a[1])[0][0].split(",").map(Number), at * 4);
    }
    return rgba;
  }

  return { size, form, fill, render };
}

/** Pixels whose colour no 8-neighbour shares (single-pixel spots, which AGENTS.md P3 forbids), as "x,y" strings. */
export function lonePixels(rgba, size, inkHex) {
  const ink = hexBytes(inkHex).join();
  const at = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? "" : Array.from(rgba.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)).join());
  const lone = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const here = at(x, y);
      if (here.endsWith(",0") || here.startsWith(ink)) continue;
      let alone = true;
      for (let dy = -1; dy <= 1 && alone; dy++) for (let dx = -1; dx <= 1 && alone; dx++) if ((dx || dy) && at(x + dx, y + dy) === here) alone = false;
      if (alone) lone.push(`${x},${y}`);
    }
  }
  return lone;
}
