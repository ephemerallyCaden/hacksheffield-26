// The fog of war (#312): which board pixels the fog covers, and where the real streets show through it. Imported by
// tools/map/demo.mjs through Node's type stripping, so it imports other modules for types only.
import type { Board } from "./board";

/** A mask over the board, `width` × `height` cells of `scale` board px each, a byte a cell (0 to 255). */
export type Mask = { width: number; height: number; scale: number; data: Uint8Array };

/** A hex on screen: its circumradius in board px, and how far a row is squashed (row pitch over √3 · radius). */
export type HexShape = { radius: number; squash: number };

/** An OSM way: its `highway` kind and its points as [lat, lng]. */
export type StreetWay = { kind: string; points: [number, number][] };

/** Which cells the fog covers (255) and which show the world (0), for the `revealed` hexes. */
export function fogMask(board: Board, shape: HexShape, revealed: ReadonlySet<string>, scale = 2): Mask {
  throw new Error(`not implemented: fogMask for ${board.hexes.length} hexes, ${revealed.size} revealed, ${shape.radius}, ${scale}`);
}

/** How much of each cell the real streets cover (0 to 255). */
export function streetMask(board: Board, shape: HexShape, ways: readonly StreetWay[], scale = 2): Mask {
  throw new Error(`not implemented: streetMask for ${board.hexes.length} hexes, ${ways.length} ways, ${shape.radius}, ${scale}`);
}
