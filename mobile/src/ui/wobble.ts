import { color, ink } from "./theme";

/**
 * The hand-inked waver of `design/ui/DESIGN.md` → The Hand-Inked Stroke Rule, as pre-drawn SVG paths that Skia draws
 * once. It stands in for the mockups' `#ink` filter (feTurbulence at base frequency 0.04, feDisplacementMap at
 * `ink.outlineWobble`): smooth two-octave noise with a 25 dp wavelength pushes each point along its normal.
 * Every shape fills a box from its top-left corner. This module doesn't import react-native, so it runs under Node.
 */

/** One pre-drawn path: filled, or stroked `strokeWidth` dp wide. `end` (0…1) draws only the start of it. */
export type InkPath = { d: string; color: string; strokeWidth?: number; end?: number; opacity?: number };

/** The `#ink` filter's turbulence wavelength in dp (1 / baseFrequency). */
const WAVELENGTH = 25;
/**
 * How far a point may move: feDisplacementMap moves a pixel by at most half its scale, and turbulence seldom nears its
 * extremes, so a fifth of the scale keeps a ring reading round, as the mockups' do.
 */
const WAVER = ink.outlineWobble / 5;
/** Points every 1.5 dp: smooth at 3 px per dp without bloating the path. */
const STEP = 1.5;
/** The noise's two octaves, weighted to sum to 1. */
const OCTAVES = [
  { wavelength: WAVELENGTH, weight: 2 / 3 },
  { wavelength: WAVELENGTH / 2, weight: 1 / 3 },
];

type Point = { x: number; y: number };
/** A point on an outline, its outward normal, and how far along the outline it lies. */
type Sample = Point & { nx: number; ny: number; s: number };
type Seeded = { seed?: number };

/** FNV-1a over a name, as tools/creatures/seed.mjs, so each key or pill wavers its own way. */
export function seedFor(name: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** mulberry32, as tools/creatures/seed.mjs, so a shape wavers the same way on every draw. */
function seeded(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Two octaves of 1D gradient (Perlin) noise along `length` dp, in about -1…1. Gradient noise crosses zero at every
 * lattice point, so it wavers without the broad lumps value noise leaves. A closed outline's noise wraps.
 */
function waver(length: number, seed: number, closed: boolean): (s: number) => number {
  const next = seeded(seed);
  const octaves = OCTAVES.map(({ wavelength, weight }) => {
    const cells = closed ? Math.max(3, Math.round(length / wavelength)) : Math.max(1, Math.ceil(length / wavelength));
    const slopes = Array.from({ length: cells + 1 }, () => next() * 2 - 1);
    if (closed) slopes[cells] = slopes[0]!;
    return { cells, slopes, weight };
  });
  return (s) =>
    octaves.reduce((sum, { cells, slopes, weight }) => {
      const x = Math.min(cells, Math.max(0, (s / length) * cells));
      const i = Math.min(cells - 1, Math.floor(x));
      const f = x - i;
      const fade = f * f * f * (f * (f * 6 - 15) + 10);
      const a = slopes[i]! * f;
      const b = slopes[i + 1]! * (f - 1);
      return sum + weight * 2 * (a + (b - a) * fade);
    }, 0);
}

/** Moves each sample along its normal by `offset` plus the waver. */
function inked(samples: Sample[], length: number, seed: number, closed: boolean, offset = 0): Point[] {
  const wave = waver(length, seed, closed);
  return samples.map(({ x, y, nx, ny, s }) => {
    const d = offset + WAVER * wave(s);
    return { x: x + nx * d, y: y + ny * d };
  });
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

/** Joins points into an SVG path. */
function svg(points: Point[], closed: boolean): string {
  const [first, ...rest] = points;
  if (!first) return "";
  return `M${fmt(first.x)} ${fmt(first.y)}${rest.map((p) => `L${fmt(p.x)} ${fmt(p.y)}`).join("")}${closed ? "Z" : ""}`;
}

/** An arc of radius `r` round (cx, cy) from angle `from` to `to` (radians, 0 = east, clockwise on screen). */
function arc(cx: number, cy: number, r: number, from: number, to: number, s0 = 0, last = true): Sample[] {
  const steps = Math.max(2, Math.ceil((Math.abs(to - from) * r) / STEP));
  return Array.from({ length: last ? steps + 1 : steps }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a), s: s0 + Math.abs(a - from) * r };
  });
}

/** A straight run from `a` to `b` with the normal (nx, ny). */
function run(a: Point, b: Point, nx: number, ny: number, s0 = 0, last = true): Sample[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(length / STEP));
  return Array.from({ length: last ? steps + 1 : steps }, (_, i) => {
    const t = i / steps;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, nx, ny, s: s0 + length * t };
  });
}

/**
 * The `offset` that lays a `width` dp stroke just inside a box's edge, as the kit's inset rings are, yet pushed out by
 * the waver so its outer edge never falls inside the box and the fill under it never shows past the ink.
 */
const insetStroke = (width: number) => WAVER - width / 2;

/**
 * A wavering circle filling a `size` dp box, starting at the top left and running clockwise, so a quarter of it
 * (`end` 0.25 in Skia) is the top arc. `offset` pushes the whole line outward.
 */
function circle(size: number, seed: number, offset = 0): string {
  const r = size / 2;
  const from = (-3 * Math.PI) / 4;
  return svg(inked(arc(r, r, r, from, from + 2 * Math.PI, 0, false), 2 * Math.PI * r, seed, true, offset), true);
}

/** A wavering pill (stadium) filling a `w` × `h` box, with fully round ends. */
function pill(w: number, h: number, seed: number, offset = 0): string {
  const r = h / 2;
  const straight = Math.max(0, w - h);
  const half = Math.PI * r;
  const samples = [
    ...run({ x: r, y: 0 }, { x: r + straight, y: 0 }, 0, -1, 0, false),
    ...arc(r + straight, r, r, -Math.PI / 2, Math.PI / 2, straight, false),
    ...run({ x: r + straight, y: h }, { x: r, y: h }, 0, 1, straight + half, false),
    ...arc(r, r, r, Math.PI / 2, (3 * Math.PI) / 2, 2 * straight + half, false),
  ];
  return svg(inked(samples, 2 * (straight + half), seed, true, offset), true);
}

/** A disc filling a `size` dp box. */
export function inkDisc(size: number, fill: string, { seed = 4 }: Seeded = {}): InkPath {
  return { d: circle(size, seed), color: fill };
}

/** A `width` dp ring just inside the edge of a `size` dp box; `end` draws only that share of it from the top left. */
export function inkRing(size: number, width: number, stroke: string, { seed = 4, end }: Seeded & { end?: number } = {}): InkPath {
  return { d: circle(size, seed, insetStroke(width)), color: stroke, strokeWidth: width, end };
}

/** A pill filling a `w` × `h` box: filled with `fill`, or with `outline` a 2 dp ring of ink just inside its edge. */
export function inkPill(w: number, h: number, look: { fill: string } | { outline: number }, { seed = 4 }: Seeded = {}): InkPath {
  if ("fill" in look) return { d: pill(w, h, seed), color: look.fill };
  return { d: pill(w, h, seed, insetStroke(look.outline)), color: color.ink, strokeWidth: look.outline };
}

/** A wavering horizontal rule `w` long, its centre `y` dp down the box. */
export function inkRule(w: number, y: number, { seed = 4 }: Seeded = {}): string {
  return svg(inked(run({ x: 0, y }, { x: w, y }, 0, 1), w, seed, false), false);
}

/**
 * A box's inked top edge as a filled band `band` dp deep along the top of a box `w` wide with `r` dp corners. Each
 * point of the lower line sits straight below its upper one, so the band thins round the corners to nothing at the
 * sides, as a CSS `border-top` does. It is raised by the waver, so the paper's own edge never shows.
 */
export function inkTopEdge(w: number, r: number, band: number, { seed = 4 }: Seeded = {}): string {
  const quarter = (Math.PI / 2) * r;
  const straight = Math.max(0, w - 2 * r);
  const samples = [
    ...arc(r, r, r, Math.PI, (3 * Math.PI) / 2, 0, false),
    ...run({ x: r, y: 0 }, { x: r + straight, y: 0 }, 0, -1, quarter, false),
    ...arc(r + straight, r, r, -Math.PI / 2, 0, quarter + straight),
  ];
  const upper = inked(samples, 2 * quarter + straight, seed, false, WAVER);
  const lower = upper.map(({ x, y }) => ({ x, y: y + band })).reverse();
  return svg([...upper, ...lower], true);
}
