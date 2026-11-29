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
  void player;
  void manual;
  void now;
  throw new Error("not implemented");
}

/**
 * One frame of the camera easing towards `target` over `dt` seconds on a critically damped spring: slightly behind
 * the walk, never past it. With `cut` (reduce motion, or a finger on the board) it jumps straight there.
 */
export function followStep(camera: Follow | null, target: Point, dt: number, cut: boolean): Follow {
  void camera;
  void target;
  void dt;
  void cut;
  throw new Error("not implemented");
}
