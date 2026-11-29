// Each town hex's own layout for the demo board (#16): how many houses its density gives it, which of its sides a
// street crosses (matched with the hex across), and where its streets, houses, gardens and trees stand. Imported by
// tools/map/demo.mjs through Node's type stripping, so it imports other modules for types only.
import type { Side } from "./board";

type Point = [number, number];

/** A town hex's layout in its own metres (x east, z south, from its centre), as design/map/src/town.mjs builds it. */
export type TownPlan = {
  paths: { points: Point[]; width: number }[];
  plaza?: { at: Point; x: number; z: number };
  fountain?: Point;
  church?: { at: Point; turn: number };
  houses: { at: Point; turn: number; storeys: number }[];
  trees: { at: Point; size: number }[];
  bushes: { at: Point; colour: string; size: number }[];
  hedges: { from: Point; to: Point }[];
};

/** A street across one side of a hex, `width` metres wide, the same on both hexes that share the side. */
export type Street = { side: Side; width: number };

export type TownHex = {
  h3: string;
  /** From `tileKind`: dense, mid, sparse, square or street. */
  kind?: string;
  /** The hex shows its church. */
  church?: boolean;
  houses: number;
  streets: Street[];
  /** Its share of green space. */
  green: number;
};

/**
 * How many houses each town hex gets, from its density (any measure; higher is denser), by rank: 1–3 for the sparser
 * half, 4–6 for the next third or so, and 7–10 only for the densest few.
 */
export function houseCounts(density: readonly number[]): number[] {
  void density;
  throw new Error("not implemented");
}

/**
 * The streets across each town hex's sides: between two neighbouring town hexes a street crosses the side they share
 * more often the more street both have (`streets`, metres per hex), seeded per side, and every town hex next to
 * another gets at least one. Busy sides get a broad street.
 */
export function streetSides(
  hexes: readonly { h3: string; terrain: string; neighbours: Partial<Record<Side, string>> }[],
  streets: ReadonlyMap<string, number>,
  seed: number,
): Map<string, Street[]> {
  void hexes;
  void streets;
  void seed;
  throw new Error("not implemented");
}

/**
 * The layout of a town hex of circumradius `radius` metres, seeded by its id: its streets run in from the middle of
 * each street side to a hub, its houses line them out to the hex's edges (or scatter, round a square, or pack in
 * rows, by its kind), and gardens, hedges and trees fill the gaps.
 */
export function townPlan(hex: TownHex, radius: number, seed: number): TownPlan {
  void hex;
  void radius;
  void seed;
  throw new Error("not implemented");
}
