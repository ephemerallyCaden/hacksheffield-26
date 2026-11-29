import type { HexTerrain } from "../../../contracts/terrain";
import type { Atlas, Board } from "./board";

/** What the board needs to know about a tile type, from its module's `meta` (design/map/README.md → A tile module). */
export type TileInfo = {
  variants: number;
  /** The height edge it drops to lower land with: `cliff` or `log`. */
  edge: string;
  /** The variant that shows a landmark, by landmark type (`church: 2`); kept for the hexes that show one. */
  landmarks?: Record<string, number>;
};

export type LayoutOptions = {
  name: string;
  /** By terrain. */
  tiles: Record<string, TileInfo>;
  /** Metres of mean elevation per height step. */
  terrace: number;
  /** The hexes whose landmark the board shows, as its tile's landmark variant. */
  landmarks: readonly string[];
  /** Picks each other hex's variant, with its id. */
  seed: number;
};

/**
 * The board for a map pack: its H3 res-9 cells laid out as flat-top hexes from their H3 local IJ coordinates, turned
 * so north is as near up as a flat-top grid allows, each raised by its elevation, with its tile variant and the edge
 * pieces along its sides.
 */
export function layoutBoard(pack: readonly HexTerrain[], atlas: Pick<Atlas, "frame" | "anchor" | "board">, options: LayoutOptions): Board {
  void pack;
  void atlas;
  void options;
  throw new Error("not implemented");
}
