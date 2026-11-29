/** One position of the demo track (contracts/track.ts → TrackPosition). */
export interface WalkPosition {
  offsetMs: number;
  lat: number;
  lng: number;
}

/** Time, injected so tests don't wait on a real clock. */
export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

/** Yields each track position at its `offsetMs` from the start, logging "simulated position" for each (C2). */
export async function* simulateWalk(_track: readonly WalkPosition[], _clock: Clock): AsyncGenerator<WalkPosition> {
  throw new Error("not implemented");
}
