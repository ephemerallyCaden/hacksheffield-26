/** A world position in metres, as Viro reports it: [x, y, z], y up. */
export type Vec3 = [number, number, number];

/** How often (ms) the camera's position reaches the Locals: 12.5 times a second at 60 fps, 10 at 30. */
const FACE_EVERY_MS = 80;

/** A Local starts turning once the camera is more than `DEAD_ZONE` degrees off its facing, and stops within `SETTLED`. */
const DEAD_ZONE = 5;
const SETTLED = 1;

/** A turn closes half the gap every `HALF_LIFE_MS`, at most `MAX_TURN` degrees a second. */
const HALF_LIFE_MS = 150;
const MAX_TURN = 120;

/** Nearer than this (m) across the floor, the camera is straight above or below. */
const OVERHEAD = 0.01;

/** The same angle in (-180, 180] degrees. */
function wrap(degrees: number): number {
  const turn = ((degrees % 360) + 360) % 360;
  return turn > 180 ? turn - 360 : turn;
}

/**
 * The yaw (degrees, -180 to 180) that turns a node's +z from `from` towards `to` about y alone, so it stays upright: a
 * creature's GLB faces +z (the `facing` check in design/creatures/README.md). `null` when `to` is straight above or below.
 */
export function yawToward(from: Vec3, to: Vec3): number | null {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  if (Math.hypot(dx, dz) < OVERHEAD) return null;
  return (Math.atan2(dx, dz) * 180) / Math.PI;
}

/** One Local's turn towards the camera (#496). */
export interface Facing {
  /** The camera at `now` (ms): the yaw (degrees) to show, the same number while it holds, or `null` before it has one. */
  update(camera: Vec3, now: number): number | null;
}

/**
 * The turn of a Local standing at `at`: it starts facing the camera, holds still while the camera wobbles within
 * `DEAD_ZONE`, and eases round after it, the short way, when it moves further, until it's within `SETTLED`.
 */
export function createFacing(at: Vec3): Facing {
  let yaw: number | null = null;
  let turning = false;
  let last = 0;
  return {
    update(camera, now) {
      const target = yawToward(at, camera);
      const dt = now - last;
      last = now;
      if (target === null) return yaw;
      if (yaw === null) {
        yaw = target;
        return yaw;
      }
      const gap = wrap(target - yaw);
      turning = Math.abs(gap) > (turning ? SETTLED : DEAD_ZONE);
      if (!turning) return yaw;
      const eased = gap * (1 - 0.5 ** (dt / HALF_LIFE_MS));
      const most = (MAX_TURN * dt) / 1_000;
      yaw = wrap(yaw + Math.max(-most, Math.min(most, eased)));
      return yaw;
    },
  };
}

/** The camera's position as Viro reports it each frame, passed on to the Locals 10–15 times a second. */
export interface CameraFeed {
  /** Viro's camera position at `now` (ms). */
  report(camera: Vec3, now: number): void;
  /** Hears each position passed on; returns the unsubscribe function. */
  subscribe(listener: (camera: Vec3, now: number) => void): () => void;
}

/** A feed that passes on one camera position every `FACE_EVERY_MS` at most, so no Local turns on every frame. */
export function createCameraFeed(): CameraFeed {
  const listeners = new Set<(camera: Vec3, now: number) => void>();
  let last = -Infinity;
  return {
    report(camera, now) {
      if (now - last < FACE_EVERY_MS) return;
      last = now;
      for (const listener of listeners) listener(camera, now);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
