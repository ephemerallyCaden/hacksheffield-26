import { afterEach, describe, expect, test, vi } from "vitest";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import { type Clock, simulateWalk, type WalkPosition } from "./walk";

const track: WalkPosition[] = demoWalk;

/** A clock that only moves when the code under test sleeps on it. */
function fakeClock(start: number): Clock {
  let now = start;
  return {
    now: () => now,
    sleep: async (ms) => {
      now += ms;
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("simulated walk (#45)", () => {
  test("simulateWalk(track, clock) yields the track's positions on the injected clock's schedule and logs \"simulated position\" once per position, with no UI marker (C2)", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const start = 1_000_000;
    const clock = fakeClock(start);

    const yielded: WalkPosition[] = [];
    const elapsedAtYield: number[] = [];
    for await (const position of simulateWalk(track, clock)) {
      yielded.push(position);
      elapsedAtYield.push(clock.now() - start);
    }

    expect(yielded).toEqual(track);
    expect(elapsedAtYield).toEqual(track.map((p) => p.offsetMs));
    const simulatedLines = log.mock.calls.filter((args) => args.some((a) => String(a).includes("simulated position")));
    expect(simulatedLines).toHaveLength(track.length);
  });
});
