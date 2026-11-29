import { describe, expect, it } from "vitest";
import type { Atlas, Board, BoardHex, Rect, Side } from "./board";
import { drawBoard, drawIds } from "./draw";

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

  it("draws no rim on a hint hex, fogged or not: its hex draws as it would unhinted, and drawBoard lists each hint hex's point on the board for #386's fireflies (MAP-STYLE rule 7)", () => {
    const atlas: Atlas = { ...ATLAS, overlays: { ...ATLAS.overlays, deadzone: [rect(0, 80)] } };
    const plain = drawBoard(BOARD, atlas, { revealed: new Set(["a"]), deadZones: new Set(["c"]) });
    const hinted = drawBoard(BOARD, atlas, { revealed: new Set(["a"]), hints: new Set(["a", "c"]), deadZones: new Set(["c"]) });
    expect({ behind: hinted.behind, front: hinted.front }).toEqual({ behind: plain.behind, front: plain.front });
    expect(hinted.hints).toEqual([
      { x: a.x, y: a.y },
      { x: c.x, y: c.y },
    ]);
    expect(plain.hints).toEqual([]);
  });

  it("washes a dead-zone hex from GET /api/map faintly over its own hex, fogged or not, on its ground: after its ground, before every prop and before the player (#62, #241, MAP-STYLE rule 7)", () => {
    const atlas: Atlas = { ...ATLAS, overlays: { ...ATLAS.overlays, deadzone: [rect(0, 80)] } };
    const wash = atlas.overlays.deadzone![0];
    const fogged = drawBoard(BOARD, atlas, { revealed: new Set(["a"]), deadZones: new Set(["c"]) });
    expect(fogged.behind.at(-1)).toEqual(at(wash, c));
    // C is a dead zone, revealed and in front of the player.
    const { behind, front } = drawBoard(BOARD, atlas, { revealed: new Set(["a", "b", "c"]), deadZones: new Set(["c"]), player: { base: 12 } });
    expect(front.filter((sprite) => sprite.rect === wash)).toEqual([]);
    const where = (frame: Rect, hex: BoardHex) => behind.findIndex((sprite) => sprite.rect === frame && sprite.x === hex.x - ATLAS.anchor[0] && sprite.y === hex.y - ATLAS.anchor[1]);
    expect(where(wash, c)).toBeGreaterThan(where(ATLAS.layers.ground.town[0], c));
    expect(where(wash, c)).toBeLessThan(behind.findIndex((sprite) => sprite.rect === ATLAS.layers.props.town[0]));
  });

  it("lists the tall grass of revealed hexes only, before or after the player by its base (#241)", () => {
    const clump = (h3: string, base: number) => ({ h3, x: 10, y: base - 2, base, variant: 0, scale: 1, phase: 0 });
    const grass = [clump("a", 9), clump("b", 15), clump("c", 18)];
    const { grass: drawn } = drawBoard({ ...BOARD, grass }, ATLAS, { revealed: new Set(["a", "b"]), player: { base: 12 } });
    expect(drawn).toEqual({ behind: [grass[0]], front: [grass[1]] });
  });

  it("draws the props and fog of hexes in front of the player after it, and the rest before it", () => {
    // The player between A's front rim (13) and B (16).
    const { behind, front } = drawBoard(BOARD, ATLAS, { revealed: new Set(["a", "b"]), current: "a", player: { base: 14 } });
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

  it("numbers the ID layer in draw order, the player with its own, so the post-process inks whatever is in front (#241)", () => {
    const clump = (h3: string, base: number) => ({ h3, x: 10, y: base - 2, base, variant: 0, scale: 1, phase: 0 });
    // A stands two steps up, with its south cliff stacked twice; the player stands between A and B.
    const board: Board = {
      ...BOARD,
      hexes: [hex("a", 10, 2, { s: "b" }, [{ style: "cliff", side: "s", drop: 2 }]), ...BOARD.hexes.slice(1)],
      grass: [clump("a", 9), clump("b", 15)],
    };
    const layers = drawBoard(board, ATLAS, { revealed: new Set(["a", "b"]), current: "a", player: { base: 14 } });
    const piece = (p: number) => ({ source: "ids", colour: p * 256 + 255, colorBlend: "modulate" });
    const one = (p: number) => ({ source: "image", colour: p * 256 + 1, colorBlend: "dstIn" });
    // Grounds and the glow take no ID; A's two cliff steps share one; the fog clears the IDs under it, its edge none.
    expect(drawIds(ATLAS, layers)).toEqual({
      behind: [null, null, null, piece(1), piece(1), piece(2)],
      grass: { behind: [one(3)], front: [one(5)] },
      player: one(4),
      front: [piece(6), { source: "image", blend: "dstOut" }, null],
    });
  });

  it("draws a raised hex's north height edge behind the player standing in it, and its south edge in front (#378)", () => {
    // B a step up, with a cliff on its north side and one on its south; the player in B, as MapScreen passes it.
    const raised: BoardHex = { ...b, height: 1, y: b.base - ATLAS.board.rise, edges: [{ style: "cliff", side: "n", drop: 1 }, { style: "cliff", side: "s", drop: 1 }] };
    const board: Board = { ...BOARD, hexes: [a, raised, c] };
    const { behind, front } = drawBoard(board, ATLAS, { revealed: new Set(["a", "b", "c"]), player: { base: b.base - 0.5 } });
    const [north, south] = [at(ATLAS.edges.cliff[0], raised), at(ATLAS.edges.cliff[3], raised)];
    expect(behind).toContainEqual(north);
    expect(front).not.toContainEqual(north);
    expect(front).toContainEqual(south);
    expect(front).toContainEqual(at(ATLAS.layers.props.town[0], raised));
  });

  it("draws each hex's trees right after its props, on the same side of the player, swaying about their base (#403)", () => {
    const atlas: Atlas = { ...ATLAS, sprites: { tree: [rect(0, 90)] } };
    const plant = (h3: string, base: number) => ({ h3, x: 12, y: base - 3, base, variant: 0, scale: 0.9, phase: 1 });
    const board: Board = { ...BOARD, plants: [plant("a", 11), plant("b", 17)] };
    const { behind, front } = drawBoard(board, atlas, { revealed: new Set(["a", "b"]), player: { base: 14 } });
    const tree = (p: ReturnType<typeof plant>) => ({ rect: atlas.sprites!.tree[0], x: p.x - ATLAS.anchor[0] * p.scale, y: p.y - ATLAS.anchor[1] * p.scale, scale: p.scale, sway: { x: p.x, y: p.y, base: p.base, phase: p.phase } });
    const [pa, pb] = board.plants!;
    expect(behind[behind.indexOf(behind.find((s) => s.rect === ATLAS.layers.props.town[0])!) + 1]).toEqual(tree(pa));
    expect(front[front.findIndex((s) => s.rect === ATLAS.layers.props.town[0]) + 1]).toEqual(tree(pb));
  });
});
