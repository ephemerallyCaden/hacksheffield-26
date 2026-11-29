import type { DemoTrack, TrackPosition } from "../../../contracts/track";

export type Clock = { now(): number; sleep(ms: number): Promise<void> };

/** The phone's clock. */
export const systemClock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };

/**
 * "Simulate walk": the track's positions, each at its `offsetMs` from the start on `clock`, logging "simulated
 * position" for each (C2: a log line, no UI marker).
 */
export async function* simulateWalk(track: DemoTrack, clock: Clock, log: (line: string) => void = console.log): AsyncGenerator<TrackPosition> {
  const start = clock.now();
  for (const [n, position] of track.entries()) {
    const wait = start + position.offsetMs - clock.now();
    if (wait > 0) await clock.sleep(wait);
    log(`simulated position ${n + 1}/${track.length}`);
    yield position;
  }
}
