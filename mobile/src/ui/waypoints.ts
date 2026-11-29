/** What the Waypoints star reads as. */
export const WAYPOINTS_LABEL = "Waypoints";

/** A stretch of text: words, or a Waypoints amount, which shows as the star and its number. */
export type WaypointsRun = { text: string; waypoints: boolean };

export function waypointsRuns(_text: string): WaypointsRun[] {
  throw new Error("not implemented");
}
