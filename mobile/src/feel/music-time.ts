/** The music's tempo and metre (#479): 84 BPM in 4/4. */
export const BPM = 84;
export const BEATS_PER_BAR = 4;
export const BAR_MS = (60_000 / BPM) * BEATS_PER_BAR;
/** A route change crossfades over this long, from the next bar line. */
export const CROSSFADE_MS = 1500;

/** When the next bar line falls at or after `now`, for loops that started at `start` (ms). */
export function nextBarAt(now: number, start: number): number {
  void now;
  void start;
  throw new Error("not implemented");
}

/** The two loops' volumes `now` into a crossfade that starts at `at`: the old one fades out as the new one fades in. */
export function crossfade(now: number, at: number): { from: number; to: number } {
  void now;
  void at;
  throw new Error("not implemented");
}

/** How loud the loop plays `t` ms after the develop swell started: down to 40% under it, then back up. */
export function duck(t: number): number {
  void t;
  throw new Error("not implemented");
}
