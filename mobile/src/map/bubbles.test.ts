import { describe, expect, it } from "vitest";
import { showBubbles, visibleBubbles, type BubbleTimes } from "./bubbles";

const NONE: BubbleTimes = new Map();
/** The time the hints first load on the map, in ms: the tests' clock. */
const LOADED = 1000;

describe("the hint speech bubbles on the map (#62)", () => {
  it("shows a bubble over each hint and dead-zone hex when the hints first load, for 2.5 s", () => {
    const shown = showBubbles(NONE, ["hint", "dead"], LOADED);
    expect(visibleBubbles(shown, LOADED)).toEqual(new Map([["hint", 1], ["dead", 1]]));
    expect(visibleBubbles(shown, LOADED + 2500)).toEqual(new Map([["hint", 1], ["dead", 1]]));
  });

  it("then fades each bubble out over 0.4 s, and it's gone", () => {
    const shown = showBubbles(NONE, ["hint"], LOADED);
    expect(visibleBubbles(shown, LOADED + 2700).get("hint")).toBeCloseTo(0.5);
    expect(visibleBubbles(shown, LOADED + 2900)).toEqual(new Map());
  });

  it("shows a bubble when a new hint arrives later, without bringing back the ones that faded", () => {
    const first = showBubbles(NONE, ["hint"], LOADED);
    const later = showBubbles(first, ["hint", "new"], LOADED + 5000);
    expect(visibleBubbles(later, LOADED + 5000)).toEqual(new Map([["new", 1]]));
  });

  it("doesn't bring a bubble back on a re-render or when the same hints arrive again", () => {
    const shown = showBubbles(NONE, ["hint", "dead"], LOADED);
    expect(showBubbles(shown, ["dead", "hint"], LOADED + 10_000)).toBe(shown);
    expect(visibleBubbles(showBubbles(shown, ["hint", "dead"], LOADED + 10_000), LOADED + 10_000)).toEqual(new Map());
  });
});
