// The fog of war (#312): which board pixels the fog covers, and where the real streets show through it. Imported by
// tools/map/demo.mjs through Node's type stripping, so it imports other modules for types only.
import type { Board, BoardHex, Side } from "./board";

/** A mask over the board, `width` × `height` cells of `scale` board px each, a byte a cell (0 to 255). */
export type Mask = { width: number; height: number; scale: number; data: Uint8Array };

/** A hex on screen: its circumradius in board px, and how far a row is squashed (row pitch over √3 · radius). */
export type HexShape = { radius: number; squash: number };

/** An OSM way: its `highway` kind, whether it has a name, and its points as [lat, lng]. */
export type StreetWay = { kind: string; named?: boolean; points: [number, number][] };

/** A path in a hex's own metres, as the town plan and the tiles take it: [x, z] from its centre, z towards the front. */
export type HexPath = { points: [number, number][]; width: number };

/**
 * The board and its geometry for laying streets into its hexes: board px per metre of the model, a hex's shape, and its
 * art pixel in board px (2 if left out; STREET_WIDTH is for 2).
 */
export type StreetBoard = { board: Board; shape: HexShape; pixelsPerMetre: number; artPixel?: number };

/** A footway, path, steps or pedestrian way with no name is a main path, drawn in explored hexes, from this long. */
export const MAIN_PATH_METRES = 60;
const FOOT = new Set(["footway", "path", "steps", "pedestrian"]);

/** A way's length in metres, along its points. */
function metres(points: readonly [number, number][]): number {
  let sum = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [[a, b], [c, d]] = [points[i], points[i + 1]];
    sum += Math.hypot((c - a) * 111_320, (d - b) * 111_320 * Math.cos((a * Math.PI) / 180));
  }
  return sum;
}

/**
 * The ways explored hexes show (#332): every named way, and the unnamed footways, paths, steps and pedestrian ways at
 * least `minimum` metres long. The fog shows them all.
 */
export function mainWays(ways: readonly StreetWay[], minimum = MAIN_PATH_METRES): StreetWay[] {
  return ways.filter((way) => way.named || (FOOT.has(way.kind) && metres(way.points) >= minimum));
}

const toBoard = (board: Board, [lat, lng]: [number, number]): [number, number] => {
  const { origin, matrix, offset } = board.geo;
  const [dLat, dLng] = [lat - origin[0], lng - origin[1]];
  return [offset[0] + matrix[0][0] * dLat + matrix[0][1] * dLng, offset[1] + matrix[1][0] * dLat + matrix[1][1] * dLng];
};

/** A way's points every `step` metres or closer, as height-0 board px. */
function resample(board: Board, points: readonly [number, number][], step = 4): [number, number][] {
  const fine: [number, number][] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const n = Math.max(1, Math.ceil(metres([p, q]) / step));
    for (let k = 0; k < n; k++) fine.push(toBoard(board, [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]));
  }
  fine.push(toBoard(board, points[points.length - 1]));
  return fine;
}

/** The hex whose centre (at height 0) is nearest a height-0 board point, if it's on the board. */
function hexAt(board: Board, shape: HexShape, [x, y]: [number, number]): BoardHex | null {
  let [best, nearest] = [Infinity, null as BoardHex | null];
  for (const hex of board.hexes) {
    const d = Math.hypot(x - hex.x, (y - hex.base) / shape.squash);
    if (d < best) [best, nearest] = [d, hex];
  }
  return best <= shape.radius ? nearest : null;
}

/** `points` with every point closer than `tolerance` to the line through its neighbours dropped (Douglas–Peucker). */
function simplify(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  let [far, at] = [0, 0];
  for (let i = 1; i < points.length - 1; i++) {
    const d = fromSegment(points[i], a, b);
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

function fromSegment(p: readonly number[], a: readonly number[], b: readonly number[]): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}

/**
 * Each hex's stretch of `ways` in its own metres, STREET_WIDTH wide: each way cut to its runs through the hex (a step
 * past its edge, so a street meets the next hex's half of it), simplified to within half an art pixel.
 */
export function hexPaths({ board, shape, pixelsPerMetre: ppm, artPixel = 2 }: StreetBoard, ways: readonly StreetWay[]): Map<string, HexPath[]> {
  const paths = new Map<string, HexPath[]>();
  for (const { kind, points } of ways) {
    const width = ((STREET_WIDTH[kind] ?? 0) * artPixel) / 2 / ppm;
    if (!width) continue;
    const fine = resample(board, points);
    const owners = fine.map((p) => hexAt(board, shape, p)?.h3 ?? null);
    for (const h3 of new Set(owners)) {
      if (!h3) continue;
      const hex = board.hexes.find((h) => h.h3 === h3)!;
      const local = (p: [number, number]): [number, number] => [(p[0] - hex.x) / ppm, (p[1] - hex.base) / (ppm * shape.squash)];
      let run: [number, number][] = [];
      const end = () => {
        if (run.length > 1) (paths.get(h3) ?? paths.set(h3, []).get(h3)!).push({ points: simplify(run, artPixel / 2 / ppm), width });
        run = [];
      };
      fine.forEach((p, i) => {
        if (owners[i] === h3 || owners[i - 1] === h3 || owners[i + 1] === h3) run.push(local(p));
        else end();
      });
      end();
    }
  }
  return paths;
}

/** The sides each hex's `ways` cross into a neighbour by, for the terrace steps. */
export function streetCrossings({ board, shape }: StreetBoard, ways: readonly StreetWay[]): Map<string, Side[]> {
  const sides = new Map<string, Set<Side>>();
  const byCell = new Map(board.hexes.map((hex) => [hex.h3, hex]));
  for (const { points } of ways) {
    const owners = resample(board, points).map((p) => hexAt(board, shape, p));
    owners.forEach((hex, i) => {
      const next = owners[i + 1];
      if (!hex || !next || hex === next) return;
      for (const [from, to] of [[hex, next], [next, hex]] as const) {
        const side = (Object.entries(from.neighbours) as [Side, string][]).find(([, h3]) => h3 === to.h3)?.[0];
        if (side && byCell.has(to.h3)) (sides.get(from.h3) ?? sides.set(from.h3, new Set()).get(from.h3)!).add(side);
      }
    });
  }
  return new Map([...sides].map(([h3, set]) => [h3, [...set]]));
}

// The develop edge (design/motion.md): the revealed mask blurred 6 board px at 2 board px an art pixel (3 art px), plus
// noise 0.9 × n − 0.45, cut at 0.5. A board of another art pixel scales the blur (#369).
const [BLUR, NOISE] = [6, 0.9];
// A street's width in board px at 2 board px an art pixel, by its `highway` kind, the same in the fog and in explored
// hexes (#332): thin, so the houses have room. A board of another art pixel scales it (`artPixel`, #369).
export const STREET_WIDTH: Readonly<Record<string, number>> = {
  primary: 10,
  secondary: 9,
  tertiary: 8,
  unclassified: 6,
  residential: 6,
  living_street: 6,
  pedestrian: 4,
  footway: 4,
  path: 4,
  steps: 4,
};

const emptyMask = (board: Board, scale: number): Mask => {
  const [width, height] = [Math.ceil(board.size[0] / scale), Math.ceil(board.size[1] / scale)];
  return { width, height, scale, data: new Uint8Array(width * height) };
};

/** Fills `hex`'s outline on screen (at its height) in `mask` with `value`. */
function fillHex(mask: Mask, hex: BoardHex, { radius, squash }: HexShape, value: number) {
  const { width, height, scale, data } = mask;
  const apothem = (radius * Math.sqrt(3)) / 2;
  const [top, bottom] = [Math.max(0, Math.floor((hex.y - apothem * squash) / scale)), Math.min(height - 1, Math.ceil((hex.y + apothem * squash) / scale))];
  for (let row = top; row <= bottom; row++) {
    const dy = Math.abs((row + 0.5) * scale - hex.y) / squash;
    if (dy > apothem) continue;
    const half = radius - dy / Math.sqrt(3);
    const [left, right] = [Math.max(0, Math.ceil((hex.x - half) / scale - 0.5)), Math.min(width - 1, Math.floor((hex.x + half) / scale - 0.5))];
    data.fill(value, row * width + left, row * width + right + 1);
  }
}

/** A box blur `reach` cells either way, along rows then columns, in place. */
function blur(values: Float32Array, width: number, height: number, reach: number) {
  const line = new Float32Array(Math.max(width, height));
  const pass = (count: number, length: number, index: (i: number, k: number) => number) => {
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += values[index(i, Math.min(length - 1, Math.max(0, k)))];
      for (let k = 0; k < length; k++) {
        line[k] = sum / (2 * reach + 1);
        sum += values[index(i, Math.min(length - 1, k + reach + 1))] - values[index(i, Math.max(0, k - reach))];
      }
      for (let k = 0; k < length; k++) values[index(i, k)] = line[k];
    }
  };
  pass(height, width, (row, k) => row * width + k);
  pass(width, height, (column, k) => k * width + column);
}

/** Seeded per-cell noise in [0, 1). */
function noise(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * How much the fog covers each cell (0 to 255), before the dither: each hex's outline on screen, back to front so a hex
 * in front covers the one behind, fogged unless revealed, and fogged round the board, blurred BLUR board px at 2 board
 * px an art pixel (scaled to `artPixel`). The app dithers it live (#386: the edge breathes); fogMask dithers it still.
 */
export function fogField(board: Board, shape: HexShape, revealed: ReadonlySet<string>, scale = 2, artPixel = 2): Mask {
  const mask = emptyMask(board, scale);
  for (const hex of board.hexes) fillHex(mask, hex, shape, revealed.has(hex.h3) ? 255 : 1);
  const values = Float32Array.from(mask.data, (v) => (v === 255 ? 1 : 0));
  const reach = Math.max(1, Math.round((BLUR * artPixel) / 2 / scale / 2));
  blur(values, mask.width, mask.height, reach);
  blur(values, mask.width, mask.height, reach);
  for (let i = 0; i < values.length; i++) mask.data[i] = Math.round((1 - values[i]) * 255);
  return mask;
}

/**
 * Which cells the fog covers (255) and which show the world (0), for the `revealed` hexes: fogField with the develop
 * dither, its noise 0.9 × n − 0.45, cut at a half.
 */
export function fogMask(board: Board, shape: HexShape, revealed: ReadonlySet<string>, scale = 2, artPixel = 2): Mask {
  const mask = fogField(board, shape, revealed, scale, artPixel);
  for (let i = 0; i < mask.data.length; i++) {
    const shown = 1 - mask.data[i] / 255 + NOISE * noise(i % mask.width, Math.floor(i / mask.width)) - NOISE / 2 >= 0.5;
    mask.data[i] = shown ? 0 : 255;
  }
  return mask;
}

/**
 * How much of each cell the real streets cover (0 to 255): each way as round-capped strokes STREET_WIDTH wide, at the
 * board pixel `board.geo` puts it. Each 4 m stretch is raised to the height of the hex whose centre (at height 0) is
 * nearest it, and `lift` board px more there: the stretches and hexes `hexPaths` gives each tile, so a street lines up
 * when its hex is revealed, across a terrace step too. Stretches off the board are left out.
 */
export function streetMask(board: Board, shape: HexShape, ways: readonly StreetWay[], scale = 2, lift: (hex: BoardHex) => number = () => 0, artPixel = 2): Mask {
  const mask = emptyMask(board, scale);
  const cover = new Float32Array(mask.width * mask.height);
  for (const { kind, points } of ways) {
    const half = ((STREET_WIDTH[kind] ?? 0) * artPixel) / 4;
    if (!half) continue;
    const fine = resample(board, points);
    for (let i = 0; i + 1 < fine.length; i++) {
      const [a0, b0] = [fine[i], fine[i + 1]];
      const hex = hexAt(board, shape, [(a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2]);
      if (!hex) continue;
      const up = hex.height * board.rise + lift(hex);
      const [ax, ay, bx, by] = [a0[0], a0[1] - up, b0[0], b0[1] - up];
      const [dx, dy] = [bx - ax, by - ay];
      const length = dx * dx + dy * dy || 1;
      const [left, right] = [Math.max(0, Math.floor((Math.min(ax, bx) - half - 1) / scale)), Math.min(mask.width - 1, Math.ceil((Math.max(ax, bx) + half + 1) / scale))];
      const [top, bottom] = [Math.max(0, Math.floor((Math.min(ay, by) - half - 1) / scale)), Math.min(mask.height - 1, Math.ceil((Math.max(ay, by) + half + 1) / scale))];
      for (let row = top; row <= bottom; row++) {
        for (let column = left; column <= right; column++) {
          const [px, py] = [(column + 0.5) * scale, (row + 0.5) * scale];
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
          const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
          const at = row * mask.width + column;
          cover[at] = Math.max(cover[at], Math.min(1, Math.max(0, (half + scale / 2 - d) / scale)));
        }
      }
    }
  }
  for (let i = 0; i < cover.length; i++) mask.data[i] = Math.round(cover[i] * 255);
  return mask;
}
