/** How long a hint's speech bubble stays on the map before it fades (#62). */
const BUBBLE_SHOW_MS = 2500;
/** How long the bubble takes to fade out. */
const BUBBLE_FADE_MS = 400;

/** When each hex's speech bubble appeared, by hex id: every hex that has had one. */
export type BubbleTimes = ReadonlyMap<string, number>;

/**
 * `shown`, plus a bubble appearing at `now` over each of `hexes` that hasn't had one. A hex keeps the time its bubble
 * first appeared, so a re-render or the same hints arriving again doesn't bring it back; with no new hex, returns `shown`.
 */
export function showBubbles(shown: BubbleTimes, hexes: Iterable<string>, now: number): BubbleTimes {
  let next: Map<string, number> | null = null;
  for (const hex of hexes) {
    if (shown.has(hex)) continue;
    next ??= new Map(shown);
    next.set(hex, now);
  }
  return next ?? shown;
}

/** The bubbles on the map at `now`, by hex id, with their opacity: 1 for 2.5 s after one appears, then down to 0 over 0.4 s. */
export function visibleBubbles(shown: BubbleTimes, now: number): ReadonlyMap<string, number> {
  const visible = new Map<string, number>();
  for (const [hex, since] of shown) {
    const opacity = Math.min(1, (since + BUBBLE_SHOW_MS + BUBBLE_FADE_MS - now) / BUBBLE_FADE_MS);
    if (opacity > 0) visible.set(hex, opacity);
  }
  return visible;
}
