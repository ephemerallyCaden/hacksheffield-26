import { describe, expect, it } from "vitest";
import type { Board, BoardHex } from "./board";
import { fogMask, streetMask } from "./fog";

// Two hexes in one column, 40 px corner to centre, rows squashed to 0.6: A, and B a row in front of it, two steps up
// (its raised back edge still 11 px in front of A's centre).
const SHAPE = { radius: 40, squash: 0.6 };
const ROW = Math.sqrt(3) * SHAPE.radius * SHAPE.squash;
const RISE = 5;
const hex = (h3: string, x: number, base: number, height: number): BoardHex => ({ h3, terrain: "grass", variant: 0, height, x, y: base - height * RISE, base, neighbours: {}, edges: [] });
const [A, B] = [hex("a", 100, 100, 0), hex("b", 100, 100 + ROW, 2)];
// x = 1000 · lng and y = −1000 · lat, in board px at height 0.
const BOARD: Board = { name: "test", size: [200, 200], rise: RISE, hexes: [A, B], geo: { origin: [0, 0], matrix: [[0, 1000], [-1000, 0]], offset: [0, 0] } };
const at = ({ width, scale, data }: { width: number; scale: number; data: Uint8Array }, x: number, y: number) => data[Math.floor(y / scale) * width + Math.floor(x / scale)];

describe("the fog of war's masks (#312)", () => {
  it("fogs every hex but the revealed ones, and the paper round the board", () => {
    const mask = fogMask(BOARD, SHAPE, new Set(["a"]));
    expect([mask.width, mask.height]).toEqual([100, 100]);
    expect(at(mask, A.x, A.y)).toBe(0);
    expect(at(mask, B.x, B.y)).toBe(255);
    expect(at(mask, 5, 195)).toBe(255);
    expect(fogMask(BOARD, SHAPE, new Set(["a"])).data).toEqual(mask.data);
  });

  it("breaks the edge between a revealed hex and the fog with the develop dither, not a hard hex wall (design/motion.md)", () => {
    const mask = fogMask(BOARD, SHAPE, new Set(["b"]));
    // B is raised two steps, so its back edge (shared with A) is drawn at y = B.y − ROW / 2.
    const edge = B.y - ROW / 2;
    const row = (y: number) => Array.from({ length: 16 }, (_, k) => at(mask, 85 + k * 2, y));
    const near = [...row(edge - 2), ...row(edge), ...row(edge + 2)];
    expect(near).toContain(0);
    expect(near).toContain(255);
    expect(new Set(row(edge - 9))).toEqual(new Set([255]));
    expect(new Set(row(edge + 9))).toEqual(new Set([0]));
  });

  it("draws each street where it lies, raised to its hex's height, wider for a road than a footway", () => {
    const road = { kind: "residential", points: [[-0.1, 0.09], [-0.1, 0.11]] as [number, number][] };
    const lane = { kind: "footway", points: [[-(100 + ROW) / 1000, 0.09], [-(100 + ROW) / 1000, 0.11]] as [number, number][] };
    const mask = streetMask(BOARD, SHAPE, [road, lane]);
    expect(at(mask, 100, 100)).toBeGreaterThan(200);
    expect(at(mask, 100, 100 + ROW - 2 * RISE)).toBeGreaterThan(100);
    expect(at(mask, 100, 100 + ROW)).toBe(0);
    const across = (y: number) => Array.from({ length: 20 }, (_, k) => at(mask, 100, y - 10 + k)).filter((v) => v > 0).length;
    expect(across(100)).toBeGreaterThan(across(100 + ROW - 2 * RISE));
  });

  it("draws a street the same number of art pixels wide at any art density (#369): half the board px at 1× as at 2×", () => {
    const road = { kind: "residential", points: [[-0.1, 0.05], [-0.1, 0.15]] as [number, number][] };
    // Its width across one column: the sum of its coverage, in board px.
    const wide = (artPixel: number) => {
      const mask = streetMask(BOARD, SHAPE, [road], 1, () => 0, artPixel);
      return Array.from({ length: 40 }, (_, k) => at(mask, 100, 80 + k)).reduce((sum, v) => sum + v / 255, 0);
    };
    expect(wide(2)).toBeGreaterThanOrEqual(5);
    expect(Math.abs(wide(1) * 2 - wide(2))).toBeLessThanOrEqual(1);
  });
});
