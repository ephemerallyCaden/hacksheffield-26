import type { FeatureCollection, Polygon } from "geojson";

/** A box as [west, south, east, north], the order of MapLibre's `LngLatBounds`. */
export type Bounds = [west: number, south: number, east: number, north: number];

/** The demo area's bounding box (design/map/DEMO-AREA.md → Bounding box). */
export const DEMO_BOUNDS: Bounds = [-1.49498, 53.37967, -1.46667, 53.38516];

export type HexOverlay = FeatureCollection<Polygon, { revealed: boolean }>;

/** The res-9 cells that overlap `bounds`: the hexes the map draws. */
export function boardCells(bounds: Bounds): string[] {
  void bounds;
  throw new Error("not implemented");
}

/** One closed hex polygon per cell, its feature id the cell, flagged `revealed` for the revealed ones. */
export function hexOverlay(cells: Iterable<string>, revealed: ReadonlySet<string>): HexOverlay {
  void cells;
  void revealed;
  throw new Error("not implemented");
}
