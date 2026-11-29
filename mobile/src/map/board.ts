// The demo map pack's shapes (`npm run map:demo`, tools/map/demo.mjs), and where a position lies on the board.
// tools/map/demo.mjs imports the board's layout and drawing modules through Node's type stripping, which can't resolve
// extensionless relative imports, so they import this module for types only.
import { cellToLatLng, latLngToCell } from "h3-js";
import type { GrassClump } from "./grass";
import { HEX_RESOLUTION } from "./reveal";

/** A box as [west, south, east, north], the order of `GET /api/map`'s `bbox`. */
export type Bounds = [west: number, south: number, east: number, north: number];

/**
 * The demo board's bounding box (#399): every hex centre of its 150 cells and a little round them, so `GET /api/map`
 * serves every hex's hints and dead zones, and under the API's 5 km a side (4.2 × 3.5 km).
 */
export const DEMO_BOUNDS: Bounds = [-1.5112, 53.3676, -1.4486, 53.3993];

/** The box `GET /api/map` is asked about for `board`: every hex centre inside, padded (#397). */
export function boardBounds(board: Board): Bounds {
  const bounds: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const hex of board.hexes) {
    const [lat, lng] = cellToLatLng(hex.h3);
    bounds[0] = Math.min(bounds[0], lng);
    bounds[1] = Math.min(bounds[1], lat);
    bounds[2] = Math.max(bounds[2], lng);
    bounds[3] = Math.max(bounds[3], lat);
  }
  const pad = 0.0005;
  return [bounds[0] - pad, bounds[1] - pad, bounds[2] + pad, bounds[3] + pad];
}

/** A flat-top hex's sides, clockwise from north, as in the atlas (design/map/README.md → The atlas). */
export type Side = "n" | "ne" | "se" | "s" | "sw" | "nw";

export type Rect = { x: number; y: number; w: number; h: number };

/**
 * `mobile/assets/map/tiles.json`: the tile atlas (design/map/README.md → The atlas), plus the map's overlays, each in
 * the same frame: `fog` (an unrevealed hex, then plain fog for below it), `fog-edge` (its hatched edge on one side, in
 * `sides` order), `highlight` (the player's hex), and `deadzone` (a faint wash over a dead-zone hex; a hint hex has none).
 */
export type Atlas = {
  /** [width, height], and the hex centre's pixel in every frame: arrays, as JSON imports type them. */
  frame: number[];
  anchor: number[];
  board: { column: number; row: number; rise: number };
  sides: Side[];
  tiles: Record<string, Rect[]>;
  layers: { ground: Record<string, Rect[]>; props: Record<string, Rect[]> };
  edges: Record<string, Rect[]>;
  overlays: Record<"fog" | "fog-edge" | "highlight", Rect[]> & Partial<Record<"deadzone", Rect[]>>;
  /** Sprites drawn on their own, each in the same frame with its pivot at `anchor`: `tall-grass` clumps by variant. */
  sprites?: Record<string, Rect[]>;
  /** The map's parchment, round the board. */
  background?: string;
  /** The object-ID atlas (design/map/README.md → The object-ID atlas): its image, in this atlas's layout. */
  ids?: { image: string };
  /** The real streets for the fog of war (#312): their coverage as alpha over the board, `scale` board px a pixel. */
  streets?: { image: string; scale: number };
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

/** A tree on the board (#403): its base (its pivot) at (`x`, `y`) in board px, its `variant` of the atlas's `tree` sprites, drawn `scale` times, and its wind phase. */
export type Plant = { h3: string; x: number; y: number; base: number; variant: number; scale: number; phase: number };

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
  /** Clumps of tall grass that part round the player (#241), back to front. */
  grass?: GrassClump[];
  /** Trees drawn on their own so they sway in the wind (#403): each its hex's, drawn after the hex's props. */
  plants?: Plant[];
};

/**
 * Where `position` is on the board: its res-9 cell, and its point on the board raised to its hex's height (none off
 * the board). `base` is the point's y at height 0, for the draw order.
 */
export function locate(board: Board, { lat, lng }: { lat: number; lng: number }): { cell: string; x: number; y: number; base: number } {
  const { origin, matrix, offset } = board.geo;
  const [dLat, dLng] = [lat - origin[0], lng - origin[1]];
  const x = offset[0] + matrix[0][0] * dLat + matrix[0][1] * dLng;
  const base = offset[1] + matrix[1][0] * dLat + matrix[1][1] * dLng;
  const cell = latLngToCell(lat, lng, HEX_RESOLUTION);
  const height = board.hexes.find((hex) => hex.h3 === cell)?.height ?? 0;
  return { cell, x, y: base - height * board.rise, base };
}
