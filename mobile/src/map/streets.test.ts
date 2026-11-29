import { describe, expect, it } from "vitest";
import type { Board, BoardHex } from "./board";
import { hexPaths, mainWays, STREET_WIDTH, streetCrossings, streetMask, type StreetWay } from "./fog";
import { townPlan } from "./plan";

// Two hexes in one column, 40 px corner to centre, rows squashed to 0.6, both at height 0: A, and B in front of it.
const SHAPE = { radius: 40, squash: 0.6 };
const ROW = Math.sqrt(3) * SHAPE.radius * SHAPE.squash;
const PPM = 400;
const hex = (h3: string, base: number, neighbours: BoardHex["neighbours"]): BoardHex => ({ h3, terrain: "town", variant: 0, height: 0, x: 100, y: base, base, neighbours, edges: [] });
const [A, B] = [hex("a", 100, { s: "b" }), hex("b", 100 + ROW, { n: "a" })];
// x = 1000 · lng and y = −1000 · lat, in board px at height 0.
const BOARD: Board = { name: "test", size: [200, 200], rise: 5, hexes: [A, B], geo: { origin: [0, 0], matrix: [[0, 1000], [-1000, 0]], offset: [0, 0] } };
const STREETS = { board: BOARD, shape: SHAPE, pixelsPerMetre: PPM };
// A street down the column from A's centre to B's: lat −0.1 to lat −(100 + ROW) / 1000, at lng 0.1.
const down: StreetWay = { kind: "residential", named: true, points: [[-0.1, 0.1], [-(100 + ROW) / 1000, 0.1]] };
const north = (metres: number): [number, number][] => [[53.38, -1.47], [53.38 + metres / 111_320, -1.47]];

describe("real streets in explored hexes (#332)", () => {
  it("shows the named streets and the main footpaths, and leaves the short unnamed ones to the fog", () => {
    const ways: StreetWay[] = [
      { kind: "residential", named: true, points: north(30) },
      { kind: "residential", named: false, points: north(200) },
      { kind: "footway", named: false, points: north(100) },
      { kind: "steps", named: false, points: north(20) },
      { kind: "footway", named: true, points: north(10) },
    ];
    expect(mainWays(ways).map((way) => ways.indexOf(way))).toEqual([0, 2, 4]);
  });

  it("cuts a street into each hex it crosses, in the hex's own metres, the two halves meeting at the shared edge", () => {
    const paths = hexPaths(STREETS, [down]);
    expect([...paths.keys()].sort()).toEqual(["a", "b"]);
    const onBoard = (h: BoardHex, [x, z]: [number, number]) => [h.x + x * PPM, h.base + z * PPM * SHAPE.squash];
    const [ofA, ofB] = [paths.get("a")!, paths.get("b")!];
    expect(ofA).toHaveLength(1);
    expect(ofB).toHaveLength(1);
    expect(ofA[0].width).toBeCloseTo(STREET_WIDTH.residential / PPM);
    const [endA, startB] = [onBoard(A, ofA[0].points.at(-1)!), onBoard(B, ofB[0].points[0])];
    expect(Math.abs(endA[1] - (100 + ROW / 2))).toBeLessThan(2);
    expect(Math.abs(startB[1] - (100 + ROW / 2))).toBeLessThan(2);
    expect(onBoard(A, ofA[0].points[0])[1]).toBeCloseTo(100, 0);
  });

  it("raises each stretch of a street in the fog to its own hex, so it meets that hex's revealed path across a terrace step", () => {
    // A shallow diagonal from inside A, a terrace above, to inside B: its one segment's midpoint is nearest B.
    const board: Board = { ...BOARD, hexes: [{ ...A, height: 1 }, B] };
    const across: StreetWay = { kind: "residential", named: true, points: [[-0.112, 0.07], [-0.13, 0.13]] };
    const mask = streetMask(board, SHAPE, [across], 1);
    const paths = hexPaths({ board, shape: SHAPE, pixelsPerMetre: PPM }, [across]);
    for (const { h3, x, base, height } of board.hexes) {
      const run = paths.get(h3)![0].points;
      const [lx, ly] = [(run[0][0] + run[run.length - 1][0]) / 2, (run[0][1] + run[run.length - 1][1]) / 2];
      const [px, py] = [x + lx * PPM, base + ly * PPM * SHAPE.squash - height * board.rise];
      expect(mask.data[Math.floor(py) * mask.width + Math.floor(px)], `${h3}'s stretch in the fog`).toBeGreaterThanOrEqual(128);
    }
  });

  it("puts terrace steps on both sides of the edge a street crosses", () => {
    const sides = streetCrossings(STREETS, [down]);
    expect(sides.get("a")).toEqual(["s"]);
    expect(sides.get("b")).toEqual(["n"]);
  });

  it("lays a town hex's houses along its real streets and keeps every house, tree and garden off them", () => {
    const street = { points: Array.from({ length: 25 }, (_, k): [number, number] => [-0.2 + k * (0.4 / 24), 0.01]), width: 0.013 };
    const plan = townPlan({ h3: "8919420cbabffff", kind: "street", houses: 6, streets: [], green: 0.2, paths: [street] }, 0.2778, 7);
    expect(plan.paths).toEqual([street]);
    const off = ([x, z]: [number, number]) => Math.abs(z - 0.01) - street.width / 2;
    expect(plan.houses.length).toBeGreaterThan(0);
    for (const house of plan.houses) expect(off(house.at)).toBeGreaterThanOrEqual(0.03 - 1e-9);
    for (const tree of plan.trees) expect(off(tree.at)).toBeGreaterThan(0);
    for (const lawn of plan.lawns) expect(off(lawn.at)).toBeGreaterThan(0);
    expect(plan.houses.some((house) => off(house.at) < 0.06)).toBe(true);
  });
});
