import type { FindScreen } from "../api/finds";

/** The Local a find popped out, as the server answered it. */
export type PoppedLocal = Extract<FindScreen, { screen: "popout" }>["local"];

/** One line of the loot drop's card: a repeat meeting's counter, a new badge, or the Waypoints the find paid. */
export type DropLine = { kind: "badge" | "waypoints" | "met"; text: string };

/**
 * The card's lines under the Local's name, in the order they drop in (#20): "Met ×N" once it has been met before (#305),
 * then its new badges and any Waypoints it paid. A repeat meeting drops no badge and pays none, so it shows only its count.
 */
export function dropLines(local: PoppedLocal): DropLine[] {
  const lines: DropLine[] = [];
  if (local.timesMet !== undefined && local.timesMet > 1) lines.push({ kind: "met", text: `Met ×${local.timesMet}` });
  for (const badge of local.loot) lines.push({ kind: "badge", text: badge.name });
  if (local.waypoints !== undefined && local.waypoints > 0) lines.push({ kind: "waypoints", text: `+${local.waypoints} Waypoints` });
  return lines;
}

/** How long after the card opens its last line (the badges, then the Waypoints) has landed: the reveal (#69) waits for it. */
export function dropLandedAt(_lines: readonly DropLine[]): number {
  throw new Error("not implemented");
}
