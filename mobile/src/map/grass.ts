// Tall grass that parts round the player (#241): where its clumps grow on the board, and how each leans away from the
// player and springs back. Imported by tools/map/demo.mjs through Node's type stripping, so it imports other modules
// for types only.
import type { Board } from "./board";

type Point = [number, number];

/** One clump of tall grass on the board: its base (its pivot) at (`x`, `y`) in board pixels, drawn `scale` times. */
export type GrassClump = { h3: string; x: number; y: number; base: number; variant: number; scale: number; phase: number };

/** A clump's lean about its base, in radians (positive leans right on screen), and how fast it's turning. */
export type Spring = { angle: number; velocity: number };

/** The furthest a clump leans, in radians, when the player stands on it. */
export const MAX_LEAN = 0.5;

export type GrassOptions = {
  /** A hex's circumradius in metres, and the board's pixels per metre and squash (row pitch over √3 · radius). */
  radius: number;
  pixelsPerMetre: number;
  squash: number;
  /** How many clump sprites there are. */
  variants: number;
  seed: number;
  /** The terrains tall grass grows on. */
  terrains: readonly string[];
  /** The paths through each hex, by its id, which the grass keeps off. */
  paths?: Readonly<Record<string, readonly { points: Point[]; width: number }[]>>;
};

// A grass hex's clumps: up to FIELD, at least SPACING metres apart, inset from its edges and clear of its paths.
const [FIELD, SPACING, INSET, PATH_ROOM] = [22, 0.055, 0.012, 0.022];
// The spring: rebounds about 45% of the swing before (ANIMATION.md → push and pull), at OMEGA radians a second.
const [OMEGA, ZETA] = [13, 0.25];
// The idle sway: a few degrees over a slow loop (ANIMATION.md → timing, idles loop over 2–3 s).
const [SWAY, SWAY_MS] = [0.04, 2600];

/** FNV-1a and mulberry32, as tools/creatures/seed.mjs, so a hex always grows the same grass. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
function seeded(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fromSegment(p: Point, a: Point, b: Point): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}

/** The clumps of tall grass on the board's grass hexes, seeded per hex, back to front by base. */
export function grassField(board: Board, options: GrassOptions): GrassClump[] {
  const { radius, pixelsPerMetre, squash, variants, seed, terrains, paths = {} } = options;
  const apothem = (radius * Math.sqrt(3)) / 2;
  const normals = Array.from({ length: 6 }, (_, k): Point => [Math.sin((k * Math.PI) / 3), -Math.cos((k * Math.PI) / 3)]);
  const inside = ([u, v]: Point) => Math.min(...normals.map(([nx, nz]) => apothem - (u * nx + v * nz)));
  const round = (value: number) => Math.round(value * 10) / 10;
  const clumps: GrassClump[] = [];
  for (const hex of board.hexes.filter((h) => terrains.includes(h.terrain))) {
    const random = seeded(hash(`${seed}:grass:${hex.h3}`));
    const lanes = paths[hex.h3] ?? [];
    const placed: Point[] = [];
    for (let i = 0; i < 400 && placed.length < FIELD; i++) {
      const at: Point = [(random() * 2 - 1) * radius, (random() * 2 - 1) * apothem];
      if (inside(at) < INSET || placed.some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < SPACING)) continue;
      if (lanes.some(({ points, width }) => points.slice(1).some((b, k) => fromSegment(at, points[k], b) < width / 2 + PATH_ROOM))) continue;
      placed.push(at);
    }
    for (const [u, v] of placed) {
      const down = v * pixelsPerMetre * squash;
      clumps.push({
        h3: hex.h3,
        x: round(hex.x + u * pixelsPerMetre),
        y: round(hex.y + down),
        base: round(hex.base + down),
        variant: Math.floor(random() * variants),
        scale: Math.round((0.85 + random() * 0.3) * 100) / 100,
        phase: Math.round(random() * 2 * Math.PI * 100) / 100,
      });
    }
  }
  return clumps.sort((a, b) => a.base - b.base || a.x - b.x);
}

/**
 * How far a clump at `clump` leans away from the player at `player` (board pixels; `base` is the point's height-0 row)
 * when the player is within `reach` pixels on the ground: more the closer, to MAX_LEAN, and none without a player.
 * A row up the screen is 1 / `squash` as far on the ground. Only the sideways part shows as a lean on screen.
 */
export function leanTarget(clump: { x: number; base: number }, player: { x: number; base: number } | null, reach: number, squash: number): number {
  if (!player) return 0;
  const [dx, dz] = [clump.x - player.x, (clump.base - player.base) / squash];
  const distance = Math.hypot(dx, dz);
  if (distance >= reach || distance === 0) return 0;
  return MAX_LEAN * (1 - distance / reach) * (dx / distance);
}

/** The spring a clump leans on, `dt` seconds on towards `target`: it overshoots and settles, as ANIMATION.md asks. */
export function springStep({ angle, velocity }: Spring, target: number, dt: number): Spring {
  const steps = Math.max(1, Math.ceil(dt * 240));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    velocity += (-OMEGA * OMEGA * (angle - target) - 2 * ZETA * OMEGA * velocity) * h;
    angle += velocity * h;
  }
  return { angle, velocity };
}

/** The furthest a tree leans in the wind, in radians (#403). */
export const MAX_SWAY = 0.12;
// The wind: a sway every WIND_PERIOD seconds, and a gust every GUST_PERIOD seconds rolling east at GUST_SPEED board px a second.
const [WIND_PERIOD, GUST_PERIOD, GUST_SPEED] = [5, 11, 60];

/** How strong the gust passing `x` (board px) is `time` seconds in, 0 to 1: gusts roll across the board west to east. */
export function gust(x: number, time: number): number {
  const wave = 0.5 + 0.5 * Math.sin((2 * Math.PI * (time - x / GUST_SPEED)) / GUST_PERIOD);
  return wave ** 4;
}

/** A tree's lean in the wind `time` seconds in, in radians: a slow sway on its own phase, stronger in a gust; none when `still`. */
export function windAngle(tree: { x: number; base: number; phase: number }, time: number, still: boolean): number {
  if (still) return 0;
  const strength = gust(tree.x, time);
  return MAX_SWAY * (0.6 * Math.sin((2 * Math.PI * time) / WIND_PERIOD + tree.phase) * (0.55 + 0.45 * strength) + 0.4 * strength);
}

/** A clump's gentle idle sway `time` milliseconds in, in radians. */
export function sway({ phase }: { phase: number }, time: number): number {
  return SWAY * Math.sin((2 * Math.PI * time) / SWAY_MS + phase);
}

/** Whether any clump's angle in `after` is more than `tolerance` radians from `before` (upright where it had none). */
export function leanMoved(before: ReadonlyMap<GrassClump, number>, after: ReadonlyMap<GrassClump, number>, tolerance: number): boolean {
  for (const [clump, angle] of after) if (Math.abs(angle - (before.get(clump) ?? 0)) > tolerance) return true;
  return false;
}
