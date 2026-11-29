/** What the Waypoints star reads as: "✦ 15" is "15 Waypoints" to a screen reader. */
export const WAYPOINTS_LABEL = "Waypoints";

/** A stretch of text: words, or a Waypoints amount, which shows as the star and its number. */
export type WaypointsRun = { text: string; waypoints: boolean };

/** An amount of Waypoints in words: "15 Waypoints", "+5 Waypoints". */
const AMOUNT = /([+-]?\d+) Waypoints?\b/g;

/**
 * Splits `text` so each Waypoints amount shows as the star and its number (#440): "You bought the hat. 12 Waypoints
 * left." → "You bought the hat.", ✦ "12", "left.". Runs are trimmed; whoever lays them out spaces them. "Waypoints"
 * with no amount stays a word. This module doesn't import react-native, so it runs under Node.
 */
export function waypointsRuns(text: string): WaypointsRun[] {
  const runs: WaypointsRun[] = [];
  const words = (from: number, to?: number) => {
    const stretch = text.slice(from, to).trim();
    if (stretch) runs.push({ text: stretch, waypoints: false });
  };
  let at = 0;
  for (const match of text.matchAll(AMOUNT)) {
    words(at, match.index);
    runs.push({ text: match[1]!, waypoints: true });
    at = match.index + match[0].length;
  }
  words(at);
  return runs;
}
