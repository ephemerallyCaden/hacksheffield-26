/** Times how long AR has tracked NORMAL without finding a surface, for the flat pop-out fallback (C2). */
export interface SurfaceWatch {
  /** Tracking changed at `now` (ms); only the time spent NORMAL counts. */
  tracking(normal: boolean, now: number): void;
  /** A hit test found a surface: the watch never expires after this. */
  found(): void;
  /** Whether 8 s of NORMAL tracking have passed with no surface, as of `now` (ms). */
  expired(now: number): boolean;
}

/** Tracking can drop for seconds, so only NORMAL time counts towards the fallback (#6's spike). */
const NO_SURFACE_MS = 8_000;

export function createSurfaceWatch(): SurfaceWatch {
  let normalMs = 0;
  let normalSince: number | null = null;
  let surface = false;
  const elapsed = (now: number) => normalMs + (normalSince === null ? 0 : now - normalSince);
  return {
    tracking(normal, now) {
      if (normal && normalSince === null) normalSince = now;
      if (!normal && normalSince !== null) {
        normalMs += now - normalSince;
        normalSince = null;
      }
    },
    found() {
      surface = true;
    },
    expired(now) {
      return !surface && elapsed(now) >= NO_SURFACE_MS;
    },
  };
}
