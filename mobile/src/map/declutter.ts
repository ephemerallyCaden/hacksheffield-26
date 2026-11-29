import type { ScreenBox } from "./labels";

/** A label on screen: higher `priority` is placed first and keeps its spot; `rect` is where it wants to stand. */
export type Placeable = { id: string; priority: number; rect: ScreenBox };

/**
 * Places labels so none overlaps another or the chrome (`obstacles`: the HUD, chips and sheet). In priority order each
 * label keeps its spot, or moves up clear of what it hits, or is hidden. Returns the vertical shift (dp, ≤ 0) of each
 * label shown; a hidden label is missing.
 */
export function declutter(labels: readonly Placeable[], obstacles: readonly ScreenBox[]): Map<string, number> {
  void labels;
  void obstacles;
  throw new Error("not implemented");
}
