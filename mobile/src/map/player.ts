import type { Rect } from "./board";

/** Which way the sprite faces on screen. */
export type Direction = "s" | "sw" | "w" | "nw" | "n" | "ne" | "e" | "se";

/** `mobile/assets/sprites/player-sprites.json` (`npm run creatures:sprites -- player`): frames by direction. */
export type PlayerSheet = {
  /** [width, height] of a frame, and the pixel on the player's point: arrays, as JSON imports type them. */
  size: number[];
  directions: Direction[];
  anchor?: number[];
  pixelsPerMetre?: number;
  /** Each clip may be framed at its own scale (`pixelsPerMetre`) and anchor, or take the sheet's. */
  clips: Record<string, { fps: number; loop: boolean; anchor?: number[]; pixelsPerMetre?: number; frames: Rect[][] }>;
};

/** Clockwise on screen from south (down). */
const CLOCKWISE: Direction[] = ["s", "sw", "w", "nw", "n", "ne", "e", "se"];

/** The direction of a move of (`dx`, `dy`) board pixels (y down), or `previous` when it barely moves. */
export function facing(dx: number, dy: number, previous: Direction): Direction {
  if (Math.hypot(dx, dy) < 0.01) return previous;
  const eighth = Math.round((Math.atan2(-dx, dy) / (2 * Math.PI)) * 8);
  return CLOCKWISE[(eighth + 8) % 8];
}

/**
 * The player's frame `elapsedMs` into its clip: `run` while it moves and `idle` while it stands, facing `direction`.
 * `anchor` is the pixel of the frame that stands on the player's point, and `pixelsPerMetre` the clip's scale.
 */
export function pose(sheet: PlayerSheet, { moving, direction, elapsedMs }: { moving: boolean; direction: Direction; elapsedMs: number }): { rect: Rect; anchor: number[]; pixelsPerMetre?: number } {
  const clip = sheet.clips[moving ? "run" : "idle"];
  const frames = clip.frames[Math.max(0, sheet.directions.indexOf(direction))];
  // A time before the clip starts (a render before the next animation tick) shows its first frame.
  const frame = Math.max(0, Math.floor((elapsedMs * clip.fps) / 1000));
  const rect = frames[clip.loop ? frame % frames.length : Math.min(frame, frames.length - 1)];
  const anchor = clip.anchor ?? sheet.anchor ?? [sheet.size[0] / 2, sheet.size[1]];
  return { rect, anchor, pixelsPerMetre: clip.pixelsPerMetre ?? sheet.pixelsPerMetre };
}
