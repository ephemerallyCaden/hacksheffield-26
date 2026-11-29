import type { Board } from "./board";
import type { District } from "./districts";

/** What the map knows when it picks the next goal: all of it already on the phone (P1). */
export interface GoalState {
  /** The res-9 hex the adventurer stands in. */
  cell: string;
  /** The map session's stirring hex: the newest never-entered one, until the player opens AR from it. */
  stirring: string | null;
  revealed: ReadonlySet<string>;
  /** The hint hexes (#62). */
  hints: readonly string[];
  districts: readonly District[];
  /** The board: its cells are what a district's completion counts, and its projection is what the arrow follows. */
  board: Board;
}

/** An arrow on the board's screen axes: up is up the screen. */
export type Arrow = "↑" | "↗" | "→" | "↘" | "↓" | "↙" | "←" | "↖";

/** The one thing to do next, as the map's chip shows it. */
export type NextGoal =
  | { kind: "stir"; text: string }
  | { kind: "hint"; text: string; arrow: Arrow }
  | { kind: "district"; text: string }
  | { kind: "charted"; text: string };

/**
 * The map's next goal: a stir in the player's hex, else the nearest unrevealed hint hex, else the current district's
 * progress, else a nudge to find a new district.
 */
export function nextGoal(state: GoalState): NextGoal {
  throw new Error(`not implemented: nextGoal(${state.cell})`);
}
