import type { Rect } from "./board";

/** Which way the sprite faces on screen. */
export type Direction = "s" | "sw" | "w" | "nw" | "n" | "ne" | "e" | "se";

/** `mobile/assets/sprites/player-sprites.json` (`npm run creatures:sprites -- player`): frames by direction. */
export type PlayerSheet = {
  size: [number, number];
  directions: Direction[];
  anchor?: [number, number];
  clips: Record<string, { fps: number; loop: boolean; anchor?: [number, number]; frames: Rect[][] }>;
};

/** The direction of a move of (`dx`, `dy`) board pixels (y down), or `previous` when it barely moves. */
export function facing(dx: number, dy: number, previous: Direction): Direction {
  void dx;
  void dy;
  void previous;
  throw new Error("not implemented");
}

/**
 * The player's frame `elapsedMs` into its clip: `run` while it moves and `idle` while it stands, facing `direction`.
 * `anchor` is the pixel of the frame that stands on the player's point.
 */
export function pose(sheet: PlayerSheet, { moving, direction, elapsedMs }: { moving: boolean; direction: Direction; elapsedMs: number }): { rect: Rect; anchor: [number, number] } {
  void sheet;
  void moving;
  void direction;
  void elapsedMs;
  throw new Error("not implemented");
}
