import { describe, expect, it } from "vitest";
import type { Atlas, Board, BoardHex, Rect, Side } from "./board";
import { drawBoard } from "./draw";

const SIDES: Side[] = ["n", "ne", "se", "s", "sw", "nw"];
const rect = (x: number, y: number): Rect => ({ x, y, w: 10, h: 10 });
const ATLAS: Atlas = {
  frame: [10, 10],
  anchor: [5, 6],
  board: { column: 8, row: 6, rise: 2 },
  sides: SIDES,
  tiles: { town: [rect(0, 0)] },
  layers: { ground: { town: [rect(0, 10)] }, props: { town: [rect(0, 20)] } },
  edges: { cliff: SIDES.map((_, k) => rect(k * 10, 30)) },
  overlays: { fog: [rect(0, 40)], "fog-edge": SIDES.map((_, k) => rect(k * 10, 50)), highlight: [rect(0, 60)] },
};

// Three town hexes in a column, north to south: A, B (a step lower), C (beside B, south-east).
const hex = (h3: string, base: number, height: number, neighbours: BoardHex["neighbours"], edges: BoardHex["edges"] = []): BoardHex => ({
  h3,
  terrain: "town",
  variant: 0,
  height,
  x: h3 === "c" ? 18 : 10,
  y: base - height * ATLAS.board.rise,
  base,
  neighbours,
  edges,
});
const BOARD: Board = {
  name: "test",
  size: [40, 40],
  rise: ATLAS.board.rise,
  hexes: [
    hex("a", 10, 1, { s: "b" }, [{ style: "cliff", side: "s", drop: 1 }]),
    hex("b", 16, 0, { n: "a", se: "c" }),
    hex("c", 19, 0, { nw: "b" }),
  ],
  geo: { origin: [0, 0], matrix: [[1, 0], [0, 1]], offset: [0, 0] },
};
const at = (frame: Rect, { x, y }: { x: number; y: number }) => ({ rect: frame, x: x - ATLAS.anchor[0], y: y - ATLAS.anchor[1] });
const [a, b, c] = BOARD.hexes;

describe("the map's revealed-hex overlay (#16)", () => {
  it("covers unrevealed hexes in fog, hatched on each side that faces a revealed hex, and makes the player's hex glow", () => {
    const { behind, front } = drawBoard(BOARD, ATLAS, { revealed: new Set(["a", "b"]), current: "b" });
    expect(behind).toEqual([
      at(ATLAS.layers.ground.town[0], a),
      at(ATLAS.layers.ground.town[0], b),
      at(ATLAS.overlays.highlight[0], b),
      at(ATLAS.edges.cliff[3], a),
      at(ATLAS.layers.props.town[0], a),
      at(ATLAS.layers.props.town[0], b),
      at(ATLAS.overlays.fog[0], c),
      at(ATLAS.overlays["fog-edge"][5], c),
    ]);
    expect(front).toEqual([]);
  });

  it("draws the props and fog of hexes in front of the player after it, and the rest before it", () => {
    const { behind, front } = drawBoard(BOARD, ATLAS, { revealed: new Set(["a", "b"]), current: "a", player: { base: 12 } });
    expect(behind).toEqual([
      at(ATLAS.layers.ground.town[0], a),
      at(ATLAS.overlays.highlight[0], a),
      at(ATLAS.layers.ground.town[0], b),
      at(ATLAS.edges.cliff[3], a),
      at(ATLAS.layers.props.town[0], a),
    ]);
    expect(front).toEqual([
      at(ATLAS.layers.props.town[0], b),
      at(ATLAS.overlays.fog[0], c),
      at(ATLAS.overlays["fog-edge"][5], c),
    ]);
  });
});
