import type { FindScreen } from "../api/finds";

type Local = Extract<FindScreen, { screen: "popout" }>["local"];

/** One line of the loot drop's card: a new badge, the Waypoints the find paid, or a repeat meeting's counter. */
export type DropLine = { kind: "badge" | "waypoints" | "met"; text: string };

/** The card's lines under the Local's name, in the order they drop in (#20, #305). */
export function dropLines(local: Local): DropLine[] {
  void local;
  throw new Error("not implemented");
}
