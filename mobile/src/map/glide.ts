import { pose, type Direction, type PlayerSheet } from "./player";
import type { LatLng } from "./reveal";

/** The adventurer gliding from one position to the next. */
export type Glide = { from: LatLng; to: LatLng; start: number; ms: number; direction: Direction };

/** Where a glide is at `now`, and whether it is still moving. */
export function positionAt({ from, to, start, ms }: Glide, now: number): { position: LatLng; moving: boolean } {
  const t = Math.min(1, Math.max(0, (now - start) / ms));
  const position = { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t };
  return { position, moving: t < 1 && (from.lat !== to.lat || from.lng !== to.lng) };
}

/** Where the adventurer is at `now`, and its sprite frame: running while it glides, idle once it stands. */
export function glidePose(sheet: PlayerSheet, glide: Glide, now: number) {
  const { position, moving } = positionAt(glide, now);
  return { position, moving, frame: pose(sheet, { moving, direction: glide.direction, elapsedMs: moving ? now - glide.start : now }) };
}
