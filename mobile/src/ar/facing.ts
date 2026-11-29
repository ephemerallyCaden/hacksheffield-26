/** A world position in metres, as Viro reports it: [x, y, z], y up. */
export type Vec3 = [number, number, number];

/**
 * The yaw (degrees, -180 to 180) that turns a node's +z from `from` towards `to` about y alone, so it stays upright: a
 * creature's GLB faces +z (the `facing` check in design/creatures/README.md). `null` when `to` is straight above or below.
 */
export function yawToward(from: Vec3, to: Vec3): number | null {
  void from;
  void to;
  throw new Error("not implemented");
}

/** One Local's turn towards the camera (#496). */
export interface Facing {
  /** The camera at `now` (ms): the yaw (degrees) to show, the same number while it holds, or `null` before it has one. */
  update(camera: Vec3, now: number): number | null;
}

/**
 * The turn of a Local standing at `at`: it starts facing the camera, holds still while the camera wobbles within a
 * small dead zone, and eases round after it, the short way, when it moves further.
 */
export function createFacing(at: Vec3): Facing {
  void at;
  throw new Error("not implemented");
}

/** The camera's position as Viro reports it each frame, passed on to the Locals 10–15 times a second. */
export interface CameraFeed {
  /** Viro's camera position at `now` (ms). */
  report(camera: Vec3, now: number): void;
  /** Hears each position passed on; returns the unsubscribe function. */
  subscribe(listener: (camera: Vec3, now: number) => void): () => void;
}

export function createCameraFeed(): CameraFeed {
  throw new Error("not implemented");
}
