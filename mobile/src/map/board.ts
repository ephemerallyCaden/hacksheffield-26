// The demo map pack's shapes (`npm run map:demo`, tools/map/demo.mjs). tools/map/demo.mjs imports the map modules
// through Node's type stripping, which can't resolve extensionless relative imports, so they import each other for
// types only.

/** A flat-top hex's sides, clockwise from north, as in the atlas (design/map/README.md → The atlas). */
export type Side = "n" | "ne" | "se" | "s" | "sw" | "nw";

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * `mobile/assets/map/tiles.json`: the tile atlas (design/map/README.md → The atlas), plus the map's overlays, each in
 * the same frame: `fog` (an unrevealed hex), `fog-edge` (its hatched edge on one side, in `sides` order) and
 * `highlight` (the player's hex).
 */
export type Atlas = {
  frame: [number, number];
  anchor: [number, number];
  board: { column: number; row: number; rise: number };
  sides: Side[];
  tiles: Record<string, Rect[]>;
  layers: { ground: Record<string, Rect[]>; props: Record<string, Rect[]> };
  edges: Record<string, Rect[]>;
  overlays: Record<"fog" | "fog-edge" | "highlight", Rect[]>;
};

/** A piece along one side of a hex: a height edge (`cliff`, `log`) stacked `drop` steps deep, a bank or a shoreline. */
export type BoardEdge = { style: string; side: Side; drop: number };

export type BoardHex = {
  h3: string;
  terrain: string;
  variant: number;
  /** Steps up from the lowest hex. */
  height: number;
  landmark?: string;
  /** The hex centre on the board, in pixels, at its height: where a frame's anchor goes. */
  x: number;
  y: number;
  /** The hex centre's y at height 0, which orders the board back to front. */
  base: number;
  neighbours: Partial<Record<Side, string>>;
  edges: BoardEdge[];
};

/** `mobile/assets/map/demo-board.json`: the demo area's hexes, laid out on a board of `size` pixels. */
export type Board = {
  name: string;
  size: [number, number];
  /** Pixels per height step. */
  rise: number;
  /** Back to front: by `base`, then west to east. */
  hexes: BoardHex[];
  /** Board pixels at height 0 from a position: `offset + matrix · (lat − origin.lat, lng − origin.lng)`. */
  geo: { origin: [number, number]; matrix: [[number, number], [number, number]]; offset: [number, number] };
};

/** The H3 resolution of the map, the reveal and the server (design/map/DEMO-AREA.md → Decisions). */
export const RESOLUTION = 9;

/**
 * Where `position` is on the board: its res-9 cell, and its point on the board raised to its hex's height (none off
 * the board). `base` is the point's y at height 0, for the draw order.
 */
export function locate(board: Board, position: { lat: number; lng: number }): { cell: string; x: number; y: number; base: number } {
  void board;
  void position;
  throw new Error("not implemented");
}
