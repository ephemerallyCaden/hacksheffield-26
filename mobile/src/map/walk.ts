import type { DemoTrack, TrackPosition } from "../../../contracts/track";

export type Clock = { now(): number; sleep(ms: number): Promise<void> };

/**
 * "Simulate walk": the track's positions, each at its `offsetMs` from the start on `clock`, logging "simulated
 * position" for each (C2: a log line, no UI marker).
 */
export async function* simulateWalk(track: DemoTrack, clock: Clock, log: (line: string) => void = console.log): AsyncGenerator<TrackPosition> {
  void track;
  void clock;
  void log;
  throw new Error("not implemented");
}
