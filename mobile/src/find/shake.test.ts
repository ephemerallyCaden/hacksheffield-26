import { describe, expect, it } from "vitest";
import { createFeel } from "../feel/feel";
import { answer, DEVELOP_START, isDeveloped, progress, sense, tap, type Develop, type Reading } from "./shake";

/** The phone lying still: gravity only. */
const REST: Reading = { x: 0, y: 0, z: 1 };
/** An ordinary jiggle while holding the phone, about 1.35 g. */
const JIGGLE: Reading = { x: 0.4, y: 0.3, z: 1.25 };
/** One stroke of a Polaroid shake, about 2.25 g. */
const STROKE: Reading = { x: 1.6, y: 0.9, z: 1.3 };

/** Strokes 300 ms apart from `from` (ms), one per beat; returns the develop and when the last stroke landed. */
function shakeFor(d: Develop, from: number, strokes: number): { d: Develop; at: number } {
  let at = from;
  for (let i = 0; i < strokes; i++, at += 300) d = sense(d, STROKE, at);
  return { d, at: at - 300 };
}

describe("shake to develop (#289): injected accelerometer readings and clock", () => {
  it("counts a shake when the acceleration's magnitude passes the threshold, debounced, and each shake advances the develop with a haptic tick that gets quicker as it nears done", () => {
    let d = DEVELOP_START;
    d = sense(d, REST, 0);
    d = sense(d, JIGGLE, 40);
    d = sense(d, REST, 80);
    expect(progress(d, 80)).toBe(0);

    // One stroke stays over the threshold for a few readings; it counts once.
    d = sense(d, STROKE, 100);
    const once = progress(d, 100);
    expect(once).toBeGreaterThan(0);
    d = sense(d, STROKE, 120);
    d = sense(d, STROKE, 140);
    expect(progress(d, 140)).toBe(once);

    // The next stroke, a beat later, advances it again.
    d = sense(d, STROKE, 400);
    expect(progress(d, 400)).toBeGreaterThan(once);

    // Shaking on to full: each shake's tick is a buzz no longer than the one before, and the last is shorter than the first.
    const reached: number[] = [];
    let shaking = DEVELOP_START;
    for (let at = 0; progress(shaking, at) < 1 && at < 10_000; at += 300) {
      shaking = sense(shaking, STROKE, at);
      reached.push(progress(shaking, at));
    }
    expect(reached.at(-1)).toBe(1);
    const vibrated: (readonly number[])[] = [];
    const feel = createFeel({ vibrate: (pattern) => void vibrated.push(pattern), playSound: async () => true, log: () => {} });
    for (const p of reached) feel.tick(p);
    const lengths = vibrated.map((pattern) => pattern.reduce((sum, ms) => sum + ms, 0));
    expect(lengths).toHaveLength(reached.length);
    lengths.slice(1).forEach((ms, i) => expect(ms).toBeLessThanOrEqual(lengths[i]));
    expect(lengths.at(-1)).toBeLessThan(lengths[0]);
  });

  it("finishes only once the server has answered and the progress is full: a few shakes after an early answer, or by itself about 2.5 s after the answer", () => {
    // Shaken full while the server is still thinking: it waits for the answer, however long that takes.
    const full = shakeFor(DEVELOP_START, 0, 20);
    expect(progress(full.d, full.at)).toBe(1);
    expect(isDeveloped(full.d, full.at)).toBe(false);
    expect(isDeveloped(full.d, 60_000)).toBe(false);
    expect(isDeveloped(answer(full.d, 60_000), 60_000)).toBe(true);

    // The server answers first: not finished yet, and a few shakes finish it well before the timeout.
    const early = answer(DEVELOP_START, 1_000);
    expect(isDeveloped(early, 1_000)).toBe(false);
    let strokes = 0;
    let d = early;
    let at = 1_000;
    while (!isDeveloped(d, at) && strokes < 10) {
      at += 300;
      d = sense(d, STROKE, at);
      strokes++;
    }
    expect(isDeveloped(d, at)).toBe(true);
    expect(strokes).toBeLessThanOrEqual(4);
    expect(at - 1_000).toBeLessThan(2_400);

    // Nobody shakes: it completes by itself about 2.5 s after the answer.
    const still = answer(DEVELOP_START, 5_000);
    expect(isDeveloped(still, 5_000 + 2_000)).toBe(false);
    expect(isDeveloped(still, 5_000 + 3_000)).toBe(true);
  });
});

describe("tap to develop (#431)", () => {
  it("adds taps and shakes to the same progress with one step per 250 ms", () => {
    const tapped = tap(DEVELOP_START, 100);
    expect(progress(tapped, 100)).toBe(1 / 8);
    expect(tap(tapped, 349)).toBe(tapped);
    expect(sense(tapped, STROKE, 349)).toBe(tapped);

    const shaken = sense(tapped, STROKE, 350);
    expect(progress(shaken, 350)).toBe(2 / 8);
    const answered = answer(shaken, 360);
    expect(tap(answered, 599)).toBe(answered);
    const tappedAfterAnswer = tap(answered, 600);
    expect(tappedAfterAnswer.shaken - answered.shaken).toBe(1 / 4);
    expect(sense(tappedAfterAnswer, STROKE, 849)).toBe(tappedAfterAnswer);
    expect(sense(tappedAfterAnswer, STROKE, 850).shaken).toBe(3 / 4);
  });

  it("finishes without a sensor either by tapping or by self-developing", () => {
    const still = answer(DEVELOP_START, 1_000);
    const tapped = [1_000, 1_250, 1_500, 1_750].reduce((d, now) => tap(d, now), still);
    expect(progress(tapped, 1_750)).toBe(1);
    expect(isDeveloped(tapped, 1_750)).toBe(true);
    expect(tap(tapped, 2_000)).toBe(tapped);
    expect(isDeveloped(still, 3_499)).toBe(false);
    expect(isDeveloped(still, 3_500)).toBe(true);
  });
});
