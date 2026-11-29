// Tall grass that parts round the player (#241): where its clumps grow on the board, and how each leans away from the
// player and springs back. Imported by tools/map/demo.mjs through Node's type stripping, so it imports other modules
// for types only.
import type { Board } from "./board";

type Point = [number, number];

/** One clump of tall grass on the board: its base (its pivot) at (`x`, `y`) in board pixels, drawn `scale` times. */
export type GrassClump = { h3: string; x: number; y: number; base: number; variant: number; scale: number; phase: number };

/** A clump's lean about its base, in radians (positive leans right on screen), and how fast it's turning. */
export type Spring = { angle: number; velocity: number };

/** The furthest a clump leans, in radians, when the player stands on it. */
export const MAX_LEAN = 0.5;

export type GrassOptions = {
  /** A hex's circumradius in metres, and the board's pixels per metre and squash (row pitch over √3 · radius). */
  radius: number;
  pixelsPerMetre: number;
  squash: number;
  /** How many clump sprites there are. */
  variants: number;
  seed: number;
  /** The terrains tall grass grows on. */
  terrains: readonly string[];
  /** The paths through each hex, by its id, which the grass keeps off. */
  paths?: Readonly<Record<string, readonly { points: Point[]; width: number }[]>>;
};

/** The clumps of tall grass on the board's grass hexes, seeded per hex, back to front by base. */
export function grassField(board: Board, options: GrassOptions): GrassClump[] {
  void board;
  void options;
  throw new Error("not implemented");
}

/**
 * How far a clump at `clump` leans away from the player at `player` (board pixels; `base` is the point's height-0 row)
 * when the player is within `reach` pixels on the ground: more the closer, to MAX_LEAN, and none without a player.
 */
export function leanTarget(clump: { x: number; base: number }, player: { x: number; base: number } | null, reach: number, squash: number): number {
  void clump;
  void player;
  void reach;
  void squash;
  throw new Error("not implemented");
}

/** The spring a clump leans on, `dt` seconds on towards `target`: it overshoots and settles, as ANIMATION.md asks. */
export function springStep(state: Spring, target: number, dt: number): Spring {
  void state;
  void target;
  void dt;
  throw new Error("not implemented");
}

/** A clump's gentle idle sway `time` milliseconds in, in radians. */
export function sway(clump: { phase: number }, time: number): number {
  void clump;
  void time;
  throw new Error("not implemented");
}
