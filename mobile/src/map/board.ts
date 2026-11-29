import type { FeatureCollection, Polygon } from "geojson";
import { cellToBoundary, POLYGON_TO_CELLS_FLAGS, polygonToCellsExperimental } from "h3-js";
import { HEX_RESOLUTION } from "./reveal";

/** A box as [west, south, east, north], the order of MapLibre's `LngLatBounds`. */
export type Bounds = [west: number, south: number, east: number, north: number];

/** The demo area's bounding box (design/map/DEMO-AREA.md → Bounding box). */
export const DEMO_BOUNDS: Bounds = [-1.49498, 53.37967, -1.46667, 53.38516];

export type HexOverlay = FeatureCollection<Polygon, { revealed: boolean }>;

/** The res-9 cells that overlap `bounds`: the hexes the map draws. */
export function boardCells([west, south, east, north]: Bounds): string[] {
  const ring = [[west, south], [east, south], [east, north], [west, north], [west, south]];
  return polygonToCellsExperimental([ring], HEX_RESOLUTION, POLYGON_TO_CELLS_FLAGS.containmentOverlapping, true);
}

/** One closed hex polygon per cell, its feature id the cell, flagged `revealed` for the revealed ones. */
export function hexOverlay(cells: Iterable<string>, revealed: ReadonlySet<string>): HexOverlay {
  return {
    type: "FeatureCollection",
    features: Array.from(cells, (cell) => ({
      type: "Feature",
      id: cell,
      // GeoJSON order ([lng, lat]) with the first point repeated at the end.
      geometry: { type: "Polygon", coordinates: [cellToBoundary(cell, true)] },
      properties: { revealed: revealed.has(cell) },
    })),
  };
}
