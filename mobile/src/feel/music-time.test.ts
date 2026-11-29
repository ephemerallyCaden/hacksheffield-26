import { describe, expect, it } from "vitest";
import { BAR_MS, crossfade, CROSSFADE_MS, duck, nextBarAt } from "./music-time";

describe("the music's timing (#479)", () => {
  it("finds the next bar line at 84 BPM in 4/4", () => {
    expect(BAR_MS).toBeCloseTo(2857.14, 1);
    expect(nextBarAt(1000, 1000)).toBe(1000);
    expect(nextBarAt(1001, 1000)).toBeCloseTo(1000 + BAR_MS);
    expect(nextBarAt(1000 + 2.5 * BAR_MS, 1000)).toBeCloseTo(1000 + 3 * BAR_MS);
  });

  it("crossfades over 1.5 s from the bar line: the old loop out as the new one in", () => {
    expect(crossfade(0, 100)).toEqual({ from: 1, to: 0 });
    const mid = crossfade(100 + CROSSFADE_MS / 2, 100);
    expect(mid.from).toBeGreaterThan(0);
    expect(mid.from).toBeLessThan(1);
    expect(mid.to).toBeGreaterThan(0);
    expect(mid.to).toBeLessThan(1);
    expect(crossfade(100 + CROSSFADE_MS, 100)).toEqual({ from: 0, to: 1 });
  });

  it("ducks the loop to 40% under the develop swell, then brings it back", () => {
    expect(duck(-1)).toBe(1);
    expect(duck(0)).toBe(1);
    expect(duck(2000)).toBeCloseTo(0.4);
    expect(duck(6000)).toBeCloseTo(0.4);
    expect(duck(20_000)).toBe(1);
    expect(duck(7500)).toBeGreaterThanOrEqual(0.4);
  });
});
