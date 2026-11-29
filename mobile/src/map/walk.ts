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
export async function* simulateWalk(track: readonly WalkPosition[], clock: Clock): AsyncGenerator<WalkPosition> {
  const start = clock.now();
  for (const position of track) {
    const wait = position.offsetMs - (clock.now() - start);
    if (wait > 0) await clock.sleep(wait);
    console.log(`simulated position ${position.offsetMs}ms`);
    yield position;
  }
}
