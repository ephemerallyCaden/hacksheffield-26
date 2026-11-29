import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gridDisk, latLngToCell, POLYGON_TO_CELLS_FLAGS, polygonToCellsExperimental } from "h3-js";
import { describe, expect, test } from "vitest";
import { FIXTURE_CONTRACTS } from "./registry";
import { HexTerrain, TerrainPack } from "./terrain";

const SAMPLE = path.join(import.meta.dirname, "..", "fixtures", "terrain", "sample.v1.json");

// The demo area from design/map/DEMO-AREA.md: its bbox (south, west, north, east) and three places.
// The bigger board (#399): today's area reaching out to the city centre and Kelham Island, 150 hexes.
const [S, W, N, E] = [53.3725, -1.504, 53.3945, -1.456];
const WESTON_PARK = latLngToCell(53.3825, -1.49, 9);
const DIAMOND = latLngToCell(53.38162, -1.48214, 9);
const CATHEDRAL = latLngToCell(53.38323, -1.46927, 9);

function demoBoard(): string[] {
  const bbox = [[S, W], [S, E], [N, E], [N, W], [S, W]];
  const overlapping = polygonToCellsExperimental(bbox, 9, POLYGON_TO_CELLS_FLAGS.containmentOverlapping);
  return [...new Set(overlapping.flatMap((cell) => gridDisk(cell, 1)))].sort();
}

const VALID = { h3: DIAMOND, terrain: "town", elevation: 101.4, landmark: "church", density: 0.8 };

describe("HexTerrain", () => {
  test("HexTerrain is a contract with h3 (res 9), terrain, elevation, landmark? and density (0–1), registered with a fixture in contracts/registry.ts", () => {
    expect(HexTerrain.safeParse(VALID).success).toBe(true);
    expect(HexTerrain.safeParse({ h3: DIAMOND, terrain: "grass", elevation: 129, density: 0 }).success).toBe(true);

    expect(HexTerrain.safeParse({ ...VALID, terrain: "lava" }).success).toBe(false);
    expect(HexTerrain.safeParse({ ...VALID, density: 1.5 }).success).toBe(false);
    expect(HexTerrain.safeParse({ ...VALID, h3: "8819420cb9fffff" }).success).toBe(false);
    expect(HexTerrain.safeParse({ ...VALID, rarity: 90 }).success).toBe(false);

    expect(FIXTURE_CONTRACTS).toContainEqual({ dir: "terrain", schema: TerrainPack });
  });

  test("the pipeline's fixtures/terrain/sample.v1.json covers every demo-board hex with terrain derived by the MAP-STYLE rules", () => {
    expect(existsSync(SAMPLE), "fixtures/terrain/sample.v1.json").toBe(true);
    const pack = TerrainPack.parse(JSON.parse(readFileSync(SAMPLE, "utf8")));

    expect(pack.map(({ h3 }) => h3).sort()).toEqual(demoBoard());

    const at = (cell: string) => pack.find(({ h3 }) => h3 === cell);
    expect(at(WESTON_PARK)?.terrain).toBe("grass");
    expect(at(CATHEDRAL)).toMatchObject({ terrain: "town", landmark: "church" });
    expect(at(WESTON_PARK)!.elevation).toBeGreaterThan(at(DIAMOND)!.elevation);
    expect(at(DIAMOND)!.elevation).toBeGreaterThan(at(CATHEDRAL)!.elevation);
  });
});
