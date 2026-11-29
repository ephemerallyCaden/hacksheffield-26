import { cellToLatLng, cellToParent, greatCircleDistance } from "h3-js";
import { locate, type Board } from "./board";
import { DISTRICT_RESOLUTION, districtCompletion, type District } from "./districts";
import { facing, type Direction } from "./player";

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
type Arrow = "↑" | "↗" | "→" | "↘" | "↓" | "↙" | "←" | "↖";

/** The one thing to do next, as the map's chip shows it. */
export type NextGoal =
  | { kind: "stir"; text: string }
  | { kind: "hint"; text: string; arrow: Arrow }
  | { kind: "district"; text: string }
  | { kind: "charted"; text: string };

const ARROWS: Record<Direction, Arrow> = { n: "↑", ne: "↗", e: "→", se: "↘", s: "↓", sw: "↙", w: "←", nw: "↖" };

/** Where a cell's centre is drawn on the board, raised to its hex's height, as the board projects a position. */
function onBoard(board: Board, cell: string) {
  const [lat, lng] = cellToLatLng(cell);
  return locate(board, { lat, lng });
}

/**
 * The map's next goal: a stir in the player's hex, else the nearest unrevealed hint hex with an arrow towards it on
 * the board, else the current district's progress, else a nudge to find a new district.
 */
export function nextGoal({ cell, stirring, revealed, hints, districts, board }: GoalState): NextGoal {
  if (stirring === cell) return { kind: "stir", text: "Something stirs here" };

  const here = cellToLatLng(cell);
  const nearest = hints
    .filter((hint) => hint !== cell && !revealed.has(hint))
    .map((hint) => ({ hint, metres: greatCircleDistance(here, cellToLatLng(hint), "m") }))
    .sort((a, b) => a.metres - b.metres)[0]?.hint;
  if (nearest !== undefined) {
    const [from, to] = [onBoard(board, cell), onBoard(board, nearest)];
    return { kind: "hint", text: "Something rare sleeps somewhere quiet", arrow: ARROWS[facing(to.x - from.x, to.y - from.y, "n")] };
  }

  const area = cellToParent(cell, DISTRICT_RESOLUTION);
  const district = districts.find((candidate) => candidate.cell === area);
  if (district) {
    const progress = districtCompletion(revealed, district.cell, board.hexes.map((hex) => hex.h3));
    if (progress.total > 0 && !progress.charted) {
      return { kind: "district", text: `${district.name} ${progress.revealed}/${progress.total} · keep walking` };
    }
  }
  return { kind: "charted", text: "Charted. Find a new district" };
}
