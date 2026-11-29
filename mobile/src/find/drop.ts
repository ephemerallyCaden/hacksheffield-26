import type { FindScreen } from "../api/finds";

type Local = Extract<FindScreen, { screen: "popout" }>["local"];

/** One line of the loot drop's card: a new badge, the Waypoints the find paid, or a repeat meeting's counter. */
export type DropLine = { kind: "badge" | "waypoints" | "met"; text: string };

/**
 * The card's lines under the Local's name, in the order they drop in (#20). A repeat meeting drops nothing,
 * so its card only counts the meetings (#305); a new Local lists its badges, then any Waypoints it paid.
 */
export function dropLines(local: Local): DropLine[] {
  if (local.repeat && local.timesMet !== undefined) return [{ kind: "met", text: `Met ×${local.timesMet}` }];
  const lines: DropLine[] = local.loot.map((badge) => ({ kind: "badge", text: badge.name }));
  if (local.waypoints !== undefined && local.waypoints > 0) lines.push({ kind: "waypoints", text: `+${local.waypoints} Waypoints` });
  return lines;
}
