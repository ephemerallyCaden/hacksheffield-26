/** The music's tempo and metre (#479): 84 BPM in 4/4. */
export const BPM = 84;
export const BEATS_PER_BAR = 4;
export const BAR_MS = (60_000 / BPM) * BEATS_PER_BAR;
/** A route change crossfades over this long, from the next bar line. */
export const CROSSFADE_MS = 1500;
/** The develop swell: the loop ducks to `DUCK_LEVEL` over `DUCK_IN_MS`, holds until `DUCK_HOLD_MS`, recovers by `DUCK_END_MS`. */
const DUCK_LEVEL = 0.4;
const DUCK_IN_MS = 500;
const DUCK_HOLD_MS = 7000;
const DUCK_END_MS = 9000;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** When the next bar line falls at or after `now`, for loops that started at `start` (ms). */
export function nextBarAt(now: number, start: number): number {
  if (now <= start) return start;
  return start + Math.ceil((now - start) / BAR_MS - 1e-9) * BAR_MS;
}

/** The two loops' volumes `now` into a crossfade that starts at `at`: the old one fades out as the new one fades in. */
export function crossfade(now: number, at: number): { from: number; to: number } {
  const t = clamp01((now - at) / CROSSFADE_MS);
  // Equal power, so the music doesn't dip in the middle of the fade.
  return { from: t === 1 ? 0 : Math.cos((t * Math.PI) / 2), to: t === 0 ? 0 : Math.sin((t * Math.PI) / 2) };
}

/** How loud the loop plays `t` ms after the develop swell started: down to 40% under it, then back up. */
export function duck(t: number): number {
  if (t <= 0 || t >= DUCK_END_MS) return 1;
  if (t < DUCK_IN_MS) return 1 - (1 - DUCK_LEVEL) * (t / DUCK_IN_MS);
  if (t <= DUCK_HOLD_MS) return DUCK_LEVEL;
  return DUCK_LEVEL + (1 - DUCK_LEVEL) * ((t - DUCK_HOLD_MS) / (DUCK_END_MS - DUCK_HOLD_MS));
}
