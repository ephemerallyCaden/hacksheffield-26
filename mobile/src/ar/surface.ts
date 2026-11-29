/** Times how long AR has tracked NORMAL without finding a surface, for the flat pop-out fallback (C2). */
export interface SurfaceWatch {
  /** Tracking changed at `now` (ms); only the time spent NORMAL counts. */
  tracking(normal: boolean, now: number): void;
  /** A hit test found a surface: the watch never expires after this. */
  found(): void;
  /** Whether 8 s of NORMAL tracking have passed with no surface, as of `now` (ms). */
  expired(now: number): boolean;
}

export function createSurfaceWatch(): SurfaceWatch {
  throw new Error("not implemented");
}
