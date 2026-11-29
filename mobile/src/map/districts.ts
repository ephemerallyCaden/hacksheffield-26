import { cellToLatLng, cellToParent } from "h3-js";

/** The H3 resolution of a district. */
export const DISTRICT_RESOLUTION = 7;

/** A district: an H3 res-7 cell, the public "area" (P1), and its name (SPEC.md → Economy). */
export interface District {
  cell: string;
  name: string;
}

/** The demo area's districts. #232's `catalogue/economy.v1.json` becomes their source once it lands. */
export const DEMO_DISTRICTS: readonly District[] = [
  { cell: "8719420cbffffff", name: "Weston Park and the Diamond" },
  { cell: "8719420c9ffffff", name: "The Cathedral" },
];

/** How much of a district's board you have explored. */
export interface DistrictCompletion {
  /** The district's board cells you have revealed. */
  revealed: number;
  /** The district's board cells: the res-9 cells of the board whose res-7 parent is the district. */
  total: number;
  /** `revealed` as a whole percentage of `total`, rounded down; 0 for a district with no board cells. */
  percent: number;
  /** Every one of the district's board cells is revealed (100%). */
  charted: boolean;
}

function districtCells(district: string, board: readonly string[]): string[] {
  return board.filter((cell) => cellToParent(cell, DISTRICT_RESOLUTION) === district);
}

/** Computed on the phone from the revealed hexes, which never leave it (P1). */
export function districtCompletion(
  revealed: ReadonlySet<string>,
  district: string,
  board: readonly string[],
): DistrictCompletion {
  const cells = districtCells(district, board);
  const total = cells.length;
  const count = cells.filter((cell) => revealed.has(cell)).length;
  return {
    revealed: count,
    total,
    percent: total === 0 ? 0 : Math.floor((count * 100) / total),
    charted: total > 0 && count === total,
  };
}

/** Where the map labels a district: the mean centre of its board cells, as [lng, lat]; null with none on the board. */
export function districtCentre(district: string, board: readonly string[]): [lng: number, lat: number] | null {
  const centres = districtCells(district, board).map((cell) => cellToLatLng(cell));
  if (centres.length === 0) return null;
  const lat = centres.reduce((sum, [cellLat]) => sum + cellLat, 0) / centres.length;
  const lng = centres.reduce((sum, [, cellLng]) => sum + cellLng, 0) / centres.length;
  return [lng, lat];
}
