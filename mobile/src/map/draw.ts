import type { Atlas, Board, Rect } from "./board";

/** One atlas frame drawn on the board: `rect` in the atlas, its top-left at (`x`, `y`) in board pixels. */
export type Sprite = { rect: Rect; x: number; y: number };

export type BoardView = {
  revealed: ReadonlySet<string>;
  /** The player's hex, which glows. */
  current?: string | null;
  /** The player's `base` (from `locate`): hexes behind it are drawn before the player, the rest after. */
  player?: { base: number } | null;
};

/**
 * The board's sprites, back to front, in two passes (design/map/README.md → The atlas): every revealed hex's ground
 * (and the player's glow), then every hex's height edges and props, or fog over a hex not yet revealed. `behind` is
 * drawn before the player and `front` after.
 */
export function drawBoard(board: Board, atlas: Atlas, view: BoardView): { behind: Sprite[]; front: Sprite[] } {
  void board;
  void atlas;
  void view;
  throw new Error("not implemented");
}
