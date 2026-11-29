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

/** Computed on the phone from the revealed hexes, which never leave it (P1). */
export function districtCompletion(
  _revealed: ReadonlySet<string>,
  _district: string,
  _board: readonly string[],
): DistrictCompletion {
  throw new Error("not implemented");
}
