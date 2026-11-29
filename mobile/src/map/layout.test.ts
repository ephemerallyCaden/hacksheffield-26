import { cellToLatLng, gridDisk } from "h3-js";
import { describe, expect, it } from "vitest";
import { TerrainPack } from "../../../contracts/terrain";
import terrain from "../../../fixtures/terrain/sample.v1.json";
import { locate, type Atlas, type Board, type BoardHex, type Side } from "./board";
import { layoutBoard } from "./layout";

// The atlas frame and pitches from `npm run map:tiles` with design/map/map-style.json (128 px hexes at 230.4 px/m).
const ATLAS: Pick<Atlas, "frame" | "anchor" | "board"> = { frame: [151, 148], anchor: [73, 94], board: { column: 96, row: 63.582, rise: 15.099 } };
// The tile modules' meta in design/map/src.
const TILES = {
  field: { variants: 2, edge: "log" },
  grass: { variants: 3, edge: "log" },
  moor: { variants: 2, edge: "cliff" },
  path: { variants: 2, edge: "cliff" },
  town: { variants: 4, edge: "cliff", landmarks: { church: 2 } },
  water: { variants: 1, edge: "cliff" },
  woodland: { variants: 3, edge: "log" },
};
const CATHEDRAL = "8919420c973ffff";
const TERRACE = 25;

const pack = TerrainPack.parse(terrain);
const demoBoard = (): Board => layoutBoard(pack, ATLAS, { name: "demo", tiles: TILES, terrace: TERRACE, landmarks: [CATHEDRAL], seed: 99 });
const cells = (board: Board) => new Map(board.hexes.map((hex) => [hex.h3, hex]));

// Each side's neighbour, in (columns, rows), and its compass bearing on a north-up board.
const SIDES: Record<Side, { step: [number, number]; bearing: number; opposite: Side }> = {
  n: { step: [0, -1], bearing: 0, opposite: "s" },
  ne: { step: [1, -0.5], bearing: 60, opposite: "sw" },
  se: { step: [1, 0.5], bearing: 120, opposite: "nw" },
  s: { step: [0, 1], bearing: 180, opposite: "n" },
  sw: { step: [-1, 0.5], bearing: 240, opposite: "ne" },
  nw: { step: [-1, -0.5], bearing: 300, opposite: "se" },
};

/** The board neighbours of `hex` that are H3 neighbours in the pack, by side. */
function sidesOf(hex: BoardHex, board: Map<string, BoardHex>): [Side, BoardHex][] {
  return (Object.entries(hex.neighbours) as [Side, string][]).map(([side, h3]) => [side, board.get(h3)!]);
}

/** The compass bearing in degrees from cell `a` to cell `b`. */
function bearing(a: string, b: string): number {
  const [[lat1, lng1], [lat2, lng2]] = [cellToLatLng(a), cellToLatLng(b)].map(([lat, lng]) => [(lat * Math.PI) / 180, (lng * Math.PI) / 180]);
  const y = Math.sin(lng2 - lng1) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lng2 - lng1);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

describe("the demo board laid out from the terrain pack's H3 cells (#16)", () => {
  it("lays the H3 cells out as a flat-top board, back to front, with each H3 neighbour one hex away on the side facing it", () => {
    const board = demoBoard();
    const byCell = cells(board);
    expect([...byCell.keys()].sort()).toEqual(pack.map((hex) => hex.h3).sort());
    const order = [...board.hexes].sort((a, b) => a.base - b.base || a.x - b.x);
    expect(board.hexes.map((hex) => hex.h3)).toEqual(order.map((hex) => hex.h3));
    for (const hex of board.hexes) {
      const real = gridDisk(hex.h3, 1).filter((cell) => cell !== hex.h3 && byCell.has(cell));
      expect(Object.values(hex.neighbours).sort(), hex.h3).toEqual(real.sort());
      for (const [side, next] of sidesOf(hex, byCell)) {
        expect(next.neighbours[SIDES[side].opposite]).toBe(hex.h3);
        expect(Math.abs(next.x - hex.x - SIDES[side].step[0] * ATLAS.board.column)).toBeLessThanOrEqual(1);
        expect(Math.abs(next.base - hex.base - SIDES[side].step[1] * ATLAS.board.row)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("keeps north up: every neighbour lies on the side within 30° of its real bearing", () => {
    const board = demoBoard();
    const byCell = cells(board);
    for (const hex of board.hexes) {
      for (const [side, next] of sidesOf(hex, byCell)) {
        const off = Math.abs(((bearing(hex.h3, next.h3) - SIDES[side].bearing + 540) % 360) - 180);
        expect(off, `${hex.h3} → ${next.h3} (${side})`).toBeLessThanOrEqual(30);
      }
    }
  });

  it(`raises each hex a step per ${TERRACE} m of elevation, with its tile's height edge on every side that drops to a lower neighbour`, () => {
    const board = demoBoard();
    const byCell = cells(board);
    const lowest = Math.min(...pack.map((hex) => hex.elevation));
    for (const source of pack) {
      const hex = byCell.get(source.h3)!;
      expect(hex.terrain).toBe(source.terrain);
      expect(hex.height, hex.h3).toBe(Math.floor((source.elevation - lowest) / TERRACE));
      expect(hex.y).toBe(Math.round(hex.base - hex.height * ATLAS.board.rise));
      const drops = sidesOf(hex, byCell)
        .filter(([, next]) => next.height < hex.height)
        .map(([side, next]) => ({ style: TILES[source.terrain].edge, side, drop: hex.height - next.height }));
      expect(hex.edges, hex.h3).toEqual(expect.arrayContaining(drops));
      expect(hex.edges).toHaveLength(drops.length);
    }
  });

  it("shows Sheffield Cathedral as a landmark: the town's church variant in its hex, and no church anywhere else", () => {
    const board = demoBoard();
    const cathedral = cells(board).get(CATHEDRAL)!;
    expect(cathedral).toMatchObject({ terrain: "town", variant: 2, landmark: "church" });
    for (const hex of board.hexes) {
      expect(hex.variant).toBeLessThan(TILES[hex.terrain as keyof typeof TILES].variants);
      if (hex.h3 !== CATHEDRAL && hex.terrain === "town") expect(hex.variant, hex.h3).not.toBe(2);
    }
  });

  it("puts a position on the board on its hex: each cell's centre lands on that hex's point, and every frame fits the board", () => {
    const board = demoBoard();
    for (const hex of board.hexes) {
      const [lat, lng] = cellToLatLng(hex.h3);
      const at = locate(board, { lat, lng });
      expect(at.cell).toBe(hex.h3);
      expect(Math.abs(at.x - hex.x), hex.h3).toBeLessThanOrEqual(1);
      expect(Math.abs(at.y - hex.y), hex.h3).toBeLessThanOrEqual(1);
      expect(Math.abs(at.base - hex.base), hex.h3).toBeLessThanOrEqual(1);
      const [left, top] = [hex.x - ATLAS.anchor[0], hex.y - ATLAS.anchor[1]];
      expect(left).toBeGreaterThanOrEqual(0);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(left + ATLAS.frame[0]).toBeLessThanOrEqual(board.size[0]);
      expect(top + ATLAS.frame[1]).toBeLessThanOrEqual(board.size[1]);
    }
  });
});
