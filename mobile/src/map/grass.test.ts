import { latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { CoverPack } from "../../../contracts/cover";
import { TerrainPack } from "../../../contracts/terrain";
import coverJson from "../../../fixtures/cover/demo.v1.json";
import terrainJson from "../../../fixtures/terrain/sample.v1.json";
import walkJson from "../../../fixtures/tracks/demo-walk.json";
import type { Atlas } from "./board";
import { drawIds } from "./draw";
import { grassField, leanMoved, leanTarget, MAX_LEAN, springStep, type GrassClump, type Spring } from "./grass";
import { layoutBoard } from "./layout";
import { pathPlan, streetSides } from "./plan";

// The demo map at 256 px hexes (460.8 px/m), as npm run map:demo renders it for the post-process (#241).
const RADIUS = 0.2778;
const PPM = 460.8;
const ATLAS: Pick<Atlas, "frame" | "anchor" | "board"> = { frame: [292, 242], anchor: [146, 134], board: { column: 192, row: 127.164, rise: 30.198 } };
const SQUASH = ATLAS.board.row / (Math.sqrt(3) * RADIUS * PPM);
const SEED = 99;
const TILES = {
  field: { variants: 2, edge: "log" },
  grass: { variants: 3, edge: "log" },
  moor: { variants: 2, edge: "cliff" },
  path: { variants: 2, edge: "cliff" },
  town: { variants: 8, edge: "cliff", landmarks: { church: 3 } },
  water: { variants: 1, edge: "cliff" },
  woodland: { variants: 3, edge: "log" },
};

/** The demo board, its grass field and the paths of the walk through its hexes. */
function demo() {
  const cover = CoverPack.parse(coverJson);
  const board = layoutBoard(TerrainPack.parse(terrainJson), ATLAS, { name: "demo", tiles: TILES, terrace: 25, landmarks: [], seed: SEED, cover });
  const route = walkJson.map(({ lat, lng }) => latLngToCell(lat, lng, 9)).filter((cell, i, cells) => cell !== cells[i - 1]);
  const streets = streetSides(board.hexes, new Map(cover.map((c) => [c.h3, c.streets])), SEED, route);
  const paths = Object.fromEntries(route.map((h3) => [h3, pathPlan(h3, streets.get(h3) ?? [], RADIUS, SEED).paths]));
  const options = { radius: RADIUS, pixelsPerMetre: PPM, squash: SQUASH, variants: 6, seed: SEED, terrains: ["grass", "moor"], paths };
  return { board, paths, options, grass: grassField(board, options) };
}

describe("tall grass that parts round the player (#241)", () => {
  it("leans a clump away from the player within reach, more the closer, and not at all beyond reach", () => {
    const clump = { x: 400, base: 300 };
    const reach = 40;
    const west = leanTarget(clump, { x: 390, base: 300 }, reach, SQUASH);
    expect(west).toBeGreaterThan(0);
    expect(leanTarget(clump, { x: 410, base: 300 }, reach, SQUASH)).toBeCloseTo(-west);
    expect(Math.abs(leanTarget(clump, { x: 396, base: 300 }, reach, SQUASH))).toBeGreaterThan(Math.abs(west));
    expect(Math.abs(leanTarget(clump, { x: 400.5, base: 300 }, reach, SQUASH))).toBeLessThanOrEqual(MAX_LEAN);
    expect(leanTarget(clump, { x: 450, base: 300 }, reach, SQUASH)).toBe(0);
    // A row on screen is a longer stretch of ground: 25 px up the screen is beyond 40 px of reach.
    expect(leanTarget(clump, { x: 400, base: 275 }, reach, SQUASH)).toBe(0);
    expect(leanTarget(clump, null, reach, SQUASH)).toBe(0);
  });

  it("springs back past upright with a rebound about 45% of the lean, then settles", () => {
    let state: Spring = { angle: 0.4, velocity: 0 };
    let [lowest, settled] = [0, Infinity];
    for (let frame = 1; frame <= 180; frame++) {
      state = springStep(state, 0, 1 / 60);
      lowest = Math.min(lowest, state.angle);
      if (Math.abs(state.angle) > 0.01) settled = Infinity;
      else if (settled === Infinity) settled = frame / 60;
    }
    expect(lowest).toBeLessThan(-0.4 * 0.3);
    expect(lowest).toBeGreaterThan(-0.4 * 0.6);
    expect(settled).toBeLessThanOrEqual(1.5);
    expect(Math.abs(state.angle)).toBeLessThan(0.01);
  });

  it("grows a seeded field of clumps on the grass hexes only, inside each hex and off its paths, the same every time", () => {
    const { board, paths, options, grass } = demo();
    const byCell = new Map(board.hexes.map((hex) => [hex.h3, hex]));
    for (const hex of board.hexes.filter((h) => h.terrain === "grass")) expect(grass.filter((c) => c.h3 === hex.h3).length, hex.h3).toBeGreaterThanOrEqual(12);
    const apothem = (RADIUS * Math.sqrt(3)) / 2;
    const sides = Array.from({ length: 6 }, (_, k) => [Math.sin((k * Math.PI) / 3), -Math.cos((k * Math.PI) / 3)]);
    for (const clump of grass) {
      const hex = byCell.get(clump.h3)!;
      expect(["grass", "moor"]).toContain(hex.terrain);
      const [u, v] = [(clump.x - hex.x) / PPM, (clump.base - hex.base) / (PPM * SQUASH)];
      expect(Math.min(...sides.map(([nx, nz]) => apothem - (u * nx + v * nz))), clump.h3).toBeGreaterThanOrEqual(0.01);
      for (const { points, width } of paths[clump.h3] ?? []) {
        for (const [px, pz] of points.slice(1)) expect(Math.hypot(u - px, v - pz)).toBeGreaterThanOrEqual(width / 2);
      }
      expect(clump.variant).toBeLessThan(6);
      expect(clump.scale).toBeGreaterThanOrEqual(0.85);
      expect(clump.scale).toBeLessThanOrEqual(1.15);
    }
    expect(grass.map((c) => c.base)).toEqual([...grass.map((c) => c.base)].sort((a, b) => a - b));
    expect(grassField(board, options)).toEqual(grass);
  });

  it("gives every clump its own ID in the ID layer, rising in draw order, so the post-process inks between clumps", () => {
    const { grass } = demo();
    const atlas = { ...ATLAS, sides: [], tiles: {}, layers: { ground: {}, props: {} }, edges: {}, overlays: { fog: [], "fog-edge": [], highlight: [] } } as Atlas;
    const ids = drawIds(atlas, { behind: [], front: [], grass: { behind: grass, front: [] } }).grass.behind;
    const colours = ids.map((draw) => (draw && "colour" in draw ? draw.colour : -1));
    expect(new Set(colours).size).toBe(grass.length);
    expect(colours).toEqual([...colours].sort((a, b) => a - b));
    expect(Math.min(...colours)).toBeGreaterThan(0);
    expect(Math.max(...colours)).toBeLessThan(2 ** 24);
  });

  it("says the grass has moved for the ID layer only once a clump has turned further than the tolerance (#241)", () => {
    const [a, b] = demo().grass;
    const before = new Map<GrassClump, number>([[a, 0.1], [b, -0.2]]);
    expect(leanMoved(before, new Map([[a, 0.11], [b, -0.21]]), 0.02)).toBe(false);
    expect(leanMoved(before, new Map([[a, 0.1], [b, -0.25]]), 0.02)).toBe(true);
    // A clump that had no angle before stood upright.
    expect(leanMoved(new Map([[a, 0.1]]), new Map([[a, 0.1], [b, 0.05]]), 0.02)).toBe(true);
  });
});
