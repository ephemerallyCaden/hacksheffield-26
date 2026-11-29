import { describe, expect, it } from "vitest";
import { CoverPack } from "../../../contracts/cover";
import { TerrainPack } from "../../../contracts/terrain";
import coverJson from "../../../fixtures/cover/demo.v1.json";
import terrainJson from "../../../fixtures/terrain/sample.v1.json";
import type { Atlas, Side } from "./board";
import { layoutBoard } from "./layout";
import { houseCounts, streetSides, townPlan, type TownHex } from "./plan";

const RADIUS = 0.2778;
const APOTHEM = (RADIUS * Math.sqrt(3)) / 2;
const SEED = 99;
const OUT: Record<Side, [number, number]> = {
  n: [0, -1],
  ne: [Math.sqrt(3) / 2, -0.5],
  se: [Math.sqrt(3) / 2, 0.5],
  s: [0, 1],
  sw: [-Math.sqrt(3) / 2, 0.5],
  nw: [-Math.sqrt(3) / 2, -0.5],
};
const OPPOSITE: Record<Side, Side> = { n: "s", ne: "sw", se: "nw", s: "n", sw: "ne", nw: "se" };
/** How far (x, z) lies inside the hex, in metres: its distance to the nearest side. */
const inside = ([x, z]: [number, number]) => Math.min(...Object.values(OUT).map(([nx, nz]) => APOTHEM - (x * nx + z * nz)));
const distance = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function fromSegment(p: [number, number], a: [number, number], b: [number, number]): number {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return distance(p, [a[0] + t * dx, a[1] + t * dz]);
}

const TOWN_KINDS = ["dense", "mid", "mid", "church", "sparse", "square", "street", "sparse"];
const TILES = {
  field: { variants: 2, edge: "log" },
  grass: { variants: 3, edge: "log" },
  moor: { variants: 2, edge: "cliff" },
  path: { variants: 2, edge: "cliff" },
  town: { variants: 8, edge: "cliff", landmarks: { church: 3 }, kinds: TOWN_KINDS },
  water: { variants: 1, edge: "cliff" },
  woodland: { variants: 3, edge: "log" },
};
const ATLAS: Pick<Atlas, "frame" | "anchor" | "board"> = { frame: [146, 121], anchor: [73, 67], board: { column: 96, row: 63.582, rise: 15.099 } };

/** The demo board, and its town hexes with their cover, streets and house counts, as tools/map/demo.mjs plans them. */
function demoTown() {
  const cover = CoverPack.parse(coverJson);
  const board = layoutBoard(TerrainPack.parse(terrainJson), ATLAS, { name: "demo", tiles: TILES, terrace: 25, landmarks: ["8919420c973ffff"], seed: SEED, cover });
  const town = board.hexes.filter((hex) => hex.terrain === "town");
  const byCell = new Map(cover.map((c) => [c.h3, c]));
  const counts = houseCounts(town.map((hex) => byCell.get(hex.h3)!.buildings));
  const streets = streetSides(board.hexes, new Map(cover.map((c) => [c.h3, c.streets])), SEED);
  const hexes: TownHex[] = town.map((hex, n) => ({
    h3: hex.h3,
    kind: TOWN_KINDS[hex.variant],
    church: hex.variant === 3,
    houses: counts[n],
    streets: streets.get(hex.h3) ?? [],
    green: byCell.get(hex.h3)!.green,
  }));
  return { hexes, neighbours: new Map(board.hexes.map((hex) => [hex.h3, hex.neighbours])) };
}

describe("each town hex's own layout on the demo board (#16)", () => {
  it("gives the sparser half of town 1–3 houses, the next third 4–6, and only the densest few 7–10", () => {
    const density = Array.from({ length: 20 }, (_, i) => 0.1 + i * 0.02);
    const counts = houseCounts([...density].reverse()).reverse();
    expect(counts.slice(0, 10).every((n) => n >= 1 && n <= 3)).toBe(true);
    expect(counts.slice(10, 17).every((n) => n >= 4 && n <= 6)).toBe(true);
    expect(counts.slice(17).every((n) => n >= 7 && n <= 10)).toBe(true);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
  });

  it("joins streets at shared edges: a street crosses a side of a town hex exactly when one crosses back from the town hex beside it", () => {
    const { hexes, neighbours: around } = demoTown();
    const byCell = new Map(hexes.map((hex) => [hex.h3, hex]));
    for (const hex of hexes) {
      const neighbours = around.get(hex.h3)!;
      for (const { side, width } of hex.streets) {
        const next = byCell.get(neighbours[side]!);
        expect(next, `${hex.h3} ${side} leads to town`).toBeDefined();
        expect(next!.streets).toContainEqual({ side: OPPOSITE[side], width });
      }
      const townNeighbours = Object.values(neighbours).filter((h3) => byCell.has(h3));
      if (townNeighbours.length) expect(hex.streets.length, hex.h3).toBeGreaterThan(0);
    }
  });

  it("lays each hex's houses out to its edges, inside it, apart and clear of its streets, with a street from the middle of every street side", () => {
    for (const hex of demoTown().hexes) {
      const plan = townPlan(hex, RADIUS, SEED);
      expect(plan.houses, hex.h3).toHaveLength(hex.houses);
      for (const [i, house] of plan.houses.entries()) {
        expect(inside(house.at), hex.h3).toBeGreaterThanOrEqual(0.03);
        for (const other of plan.houses.slice(i + 1)) expect(distance(house.at, other.at), hex.h3).toBeGreaterThanOrEqual(0.05);
        for (const { points, width } of plan.paths) {
          for (let k = 0; k + 1 < points.length; k++) expect(fromSegment(house.at, points[k], points[k + 1]), hex.h3).toBeGreaterThanOrEqual(width / 2 + 0.02);
        }
      }
      for (const { side, width } of hex.streets) {
        const middle: [number, number] = [OUT[side][0] * APOTHEM, OUT[side][1] * APOTHEM];
        expect(plan.paths.some((p) => p.width === width && distance(p.points[0], middle) < 0.012), `${hex.h3} ${side}`).toBe(true);
      }
      if (hex.houses >= 3) expect(Math.min(...plan.houses.map((house) => inside(house.at))), hex.h3).toBeLessThanOrEqual(0.35 * APOTHEM);
    }
  });

  it("varies the layout per hex, the same every time for the same hex", () => {
    const [hex] = demoTown().hexes;
    expect(townPlan(hex, RADIUS, SEED)).toEqual(townPlan(hex, RADIUS, SEED));
    const twin = { ...hex, h3: "8919420cbb3ffff" === hex.h3 ? "8919420cbabffff" : "8919420cbb3ffff" };
    expect(townPlan(twin, RADIUS, SEED).houses).not.toEqual(townPlan(hex, RADIUS, SEED).houses);
  });
});
