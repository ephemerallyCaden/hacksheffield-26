/** One accelerometer reading in g, as expo-sensors' `Accelerometer` reports it (about 1 g at rest, from gravity). */
export type Reading = { x: number; y: number; z: number };

/**
 * The develop's state: how far shakes or taps have brought the print (0 to 1), the last counted step and the server's answer,
 * in ms, and how long the print holds once full before it finishes (#290).
 */
export type Develop = { shaken: number; lastShakeAt?: number; answeredAt?: number; holdMs?: number };

export const DEVELOP_START: Develop = { shaken: 0 };

/** Accelerometer readings this far apart catch a shake's peaks. */
export const READING_MS = 20;
/** A reading is a shake once the acceleration's magnitude passes this; holding or walking with the phone stays under it. */
const SHAKE_G = 1.8;
/** A stroke stays over the threshold for a few readings; it counts once, and the next can't count for this long. */
const SHAKE_DEBOUNCE_MS = 250;
/** While the server hasn't answered, this many shakes bring the print from latent to full. */
const SHAKES_TO_FULL = 8;
/** Once it has answered, each shake counts for more, so this many finish it from latent. */
const SHAKES_TO_FINISH = 4;
/** After the answer the print also fills by itself, reaching full this long after it, so nobody is stuck. */
const SELF_DEVELOP_MS = 2_500;

/**
 * Feeds one accelerometer reading taken at `now`. A new shake (magnitude over 1.8 g, at most one per 250 ms) steps
 * the print towards full: 1/8 while the server hasn't answered, 1/4 once it has. Returns `d` itself when the reading
 * isn't a new shake or the print is already full, so the caller ticks only on a shake that advanced it.
 */
export function sense(d: Develop, { x, y, z }: Reading, now: number): Develop {
  return Math.hypot(x, y, z) > SHAKE_G ? tap(d, now) : d;
}

/** A deliberate input advances the print, sharing the shake debounce and step sizes. */
export function tap(d: Develop, now: number): Develop {
  if (d.shaken >= 1) return d;
  if (d.lastShakeAt !== undefined && now - d.lastShakeAt < SHAKE_DEBOUNCE_MS) return d;
  const step = d.answeredAt === undefined ? 1 / SHAKES_TO_FULL : 1 / SHAKES_TO_FINISH;
  return { ...d, shaken: Math.min(1, d.shaken + step), lastShakeAt: now };
}

/**
 * The server answered at `now` with a Local: from here a few shakes finish the print, or it fills by itself. Once full,
 * it holds `holdMs` longer before it finishes (a legendary's tier hint, #290).
 */
export function answer(d: Develop, now: number, holdMs = 0): Develop {
  return d.answeredAt === undefined ? { ...d, answeredAt: now, holdMs } : d;
}

/**
 * How far the print has developed at `now`, 0 to 1: what shaking brought it to, and after the answer, its own filling.
 * What's left is the product of what each leaves, so it is exactly 1 once either is full.
 */
export function progress(d: Develop, now: number): number {
  if (d.answeredAt === undefined) return d.shaken;
  const filled = Math.min(1, Math.max(0, (now - d.answeredAt) / SELF_DEVELOP_MS));
  return 1 - (1 - d.shaken) * (1 - filled);
}

/**
 * The print finishes once the server has answered and its progress has been full for its hold. It was full from the
 * shake that filled it (never before the answer) or from when it filled itself, whichever came first.
 */
export function isDeveloped(d: Develop, now: number): boolean {
  if (d.answeredAt === undefined) return false;
  const filled = d.answeredAt + SELF_DEVELOP_MS;
  const fullAt = d.shaken >= 1 ? Math.min(filled, Math.max(d.answeredAt, d.lastShakeAt ?? d.answeredAt)) : filled;
  return now >= fullAt + (d.holdMs ?? 0);
}
