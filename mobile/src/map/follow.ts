/** A point on the board, in board px. */
export type Point = { x: number; y: number };

/** The camera as it eases: where it looks and how fast it's moving, in board px and px/s. */
export type Follow = { x: number; y: number; vx: number; vy: number };

/** Where the player last dragged or pinched the camera to, and when (ms). */
export type Manual = { at: Point; since: number };

/** How long after a drag the camera stays where it was put before it follows the player again. */
export const RESUME_MS = 4000;

/** The point the camera should look at: where the player put it, for a few seconds after a drag, else the player. */
export function followTarget(player: Point, manual: Manual | null, now: number): Point {
  return manual && now - manual.since < RESUME_MS ? manual.at : player;
}

/** How stiff the follow is (rad/s): it settles about 0.8 s behind a stop. */
const OMEGA = 6;
/** A frame longer than this (a stall, or the app coming back) eases as if it were this long. */
const LONGEST_FRAME = 0.1;

/** The exact step of a critically damped spring at `x`, moving at `v`, towards `target` over `dt` seconds. */
function spring(x: number, v: number, target: number, dt: number): [number, number] {
  const offset = x - target;
  const decay = Math.exp(-OMEGA * dt);
  const drift = (v + OMEGA * offset) * dt;
  return [target + (offset + drift) * decay, (v - OMEGA * drift) * decay];
}

/**
 * One frame of the camera easing towards `target` over `dt` seconds on a critically damped spring: slightly behind
 * the walk, never past it. With `cut` (reduce motion, or a finger on the board) it jumps straight there.
 */
export function followStep(camera: Follow | null, target: Point, dt: number, cut: boolean): Follow {
  if (!camera || cut) return { x: target.x, y: target.y, vx: 0, vy: 0 };
  const step = Math.min(LONGEST_FRAME, Math.max(0, dt));
  const [x, vx] = spring(camera.x, camera.vx, target.x, step);
  const [y, vy] = spring(camera.y, camera.vy, target.y, step);
  return { x, y, vx, vy };
}
