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

/** The board and its geometry for laying streets into its hexes: board px per metre of the model, and a hex's shape. */
export type StreetBoard = { board: Board; shape: HexShape; pixelsPerMetre: number };

/** The ways explored hexes show (#332): every named way, and the unnamed footways, paths, steps and pedestrian ways long enough. */
export function mainWays(ways: readonly StreetWay[]): StreetWay[] {
  throw new Error(`not implemented: mainWays over ${ways.length} ways`);
}

/** Each hex's stretch of `ways` in its own metres. */
export function hexPaths(streets: StreetBoard, ways: readonly StreetWay[]): Map<string, HexPath[]> {
  throw new Error(`not implemented: hexPaths for ${streets.board.hexes.length} hexes, ${ways.length} ways`);
}

/** The sides each hex's `ways` cross into a neighbour by. */
export function streetCrossings(streets: StreetBoard, ways: readonly StreetWay[]): Map<string, Side[]> {
  throw new Error(`not implemented: streetCrossings for ${streets.board.hexes.length} hexes, ${ways.length} ways`);
}

// The develop edge (design/motion.md): the revealed mask blurred 6 board px, plus noise 0.9 × n − 0.45, cut at 0.5.
const [BLUR, NOISE] = [6, 0.9];
// A street's width on the board in px, by its `highway` kind: drawn for the way it reads, not to scale.
export const STREET_WIDTH: Readonly<Record<string, number>> = {
  primary: 16,
  secondary: 14,
  tertiary: 12,
  unclassified: 11,
  residential: 11,
  living_street: 10,
  pedestrian: 10,
  footway: 5,
  path: 5,
  steps: 6,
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
 * Which cells the fog covers (255) and which show the world (0), for the `revealed` hexes: each hex's outline on
 * screen, back to front so a hex in front covers the one behind, fogged unless revealed, and fogged round the board.
 * The edge is the develop dither: blurred BLUR board px, with noise, cut at a half.
 */
export function fogMask(board: Board, shape: HexShape, revealed: ReadonlySet<string>, scale = 2): Mask {
  const mask = emptyMask(board, scale);
  for (const hex of board.hexes) fillHex(mask, hex, shape, revealed.has(hex.h3) ? 255 : 1);
  const values = Float32Array.from(mask.data, (v) => (v === 255 ? 1 : 0));
  const reach = Math.max(1, Math.round(BLUR / scale / 2));
  blur(values, mask.width, mask.height, reach);
  blur(values, mask.width, mask.height, reach);
  for (let i = 0; i < values.length; i++) {
    const shown = values[i] + NOISE * noise(i % mask.width, Math.floor(i / mask.width)) - NOISE / 2 >= 0.5;
    mask.data[i] = shown ? 0 : 255;
  }
  return mask;
}

/**
 * How much of each cell the real streets cover (0 to 255): each way as round-capped strokes STREET_WIDTH wide, at the
 * board pixel `board.geo` puts it, raised to the height of the hex whose centre (at height 0) is nearest. Points off
 * the board are left out.
 */
export function streetMask(board: Board, shape: HexShape, ways: readonly StreetWay[], scale = 2): Mask {
  const mask = emptyMask(board, scale);
  const { origin, matrix, offset } = board.geo;
  const flat = ([lat, lng]: [number, number]): [number, number] => {
    const [dLat, dLng] = [lat - origin[0], lng - origin[1]];
    return [offset[0] + matrix[0][0] * dLat + matrix[0][1] * dLng, offset[1] + matrix[1][0] * dLat + matrix[1][1] * dLng];
  };
  /** The hex a height-0 board point lies in, if it's on the board. */
  const hexOf = ([x, y]: [number, number]) => {
    let [best, nearest] = [Infinity, null as BoardHex | null];
    for (const hex of board.hexes) {
      const d = Math.hypot(x - hex.x, (y - hex.base) / shape.squash);
      if (d < best) [best, nearest] = [d, hex];
    }
    return best <= shape.radius ? nearest : null;
  };
  const cover = new Float32Array(mask.width * mask.height);
  for (const { kind, points } of ways) {
    const half = (STREET_WIDTH[kind] ?? 0) / 2;
    if (!half) continue;
    for (let i = 0; i + 1 < points.length; i++) {
      const [a0, b0] = [flat(points[i]), flat(points[i + 1])];
      const hex = hexOf([(a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2]);
      if (!hex) continue;
      const lift = hex.height * board.rise;
      const [ax, ay, bx, by] = [a0[0], a0[1] - lift, b0[0], b0[1] - lift];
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
