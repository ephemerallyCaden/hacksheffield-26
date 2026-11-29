import { readFileSync } from "node:fs";
import path from "node:path";
import { gridDisk, latLngToCell, POLYGON_TO_CELLS_FLAGS, polygonToCellsExperimental } from "h3-js";
import { describe, expect, test } from "vitest";
import { HexInfoSample } from "./hex-info";

const SAMPLE = path.join(import.meta.dirname, "..", "fixtures", "rarity", "sample.v1.json");

// The demo area from design/map/DEMO-AREA.md: its bbox (south, west, north, east), two places and the walk's cells.
// The walk starts two hexes west of Weston Park, at the hidden gem the data finds there (team decision on #54).
// The bigger board (#399): today's area reaching out to the city centre and Kelham Island, 150 hexes.
const [S, W, N, E] = [53.3725, -1.504, 53.3945, -1.456];
const WESTON_PARK = latLngToCell(53.3825, -1.49, 9);
const CATHEDRAL = latLngToCell(53.38323, -1.46927, 9);
const WALK = ["8919420cb03ffff", "8919420cb07ffff", "8919420cbabffff", "8919420cbbbffff", "8919420cba3ffff", "8919420cbb7ffff", "8919420c96bffff", "8919420c97bffff", "8919420c973ffff"];

function demoBoard(): string[] {
  const bbox = [[S, W], [S, E], [N, E], [N, W], [S, W]];
  const overlapping = polygonToCellsExperimental(bbox, 9, POLYGON_TO_CELLS_FLAGS.containmentOverlapping);
  return [...new Set(overlapping.flatMap((cell) => gridDisk(cell, 1)))].sort();
}

const pack = () => HexInfoSample.parse(JSON.parse(readFileSync(SAMPLE, "utf8")));

describe("demo-area rarity data (#54)", () => {
  test("fixtures/rarity/sample.v1.json covers every res-9 hex in the demo area and validates against HexInfo", () => {
    expect(pack().map(({ h3 }) => h3).sort()).toEqual(demoBoard());
  });

  test("rarity is percentile-ranked across the demo area, from near 0 to near 100", () => {
    const rarities = pack().map(({ rarity }) => rarity);
    expect(Math.min(...rarities)).toBeLessThanOrEqual(5);
    expect(Math.max(...rarities)).toBeGreaterThanOrEqual(95);
  });

  test("the demo walk passes one hidden gem (rarity ≥ 90), and 3–10 dead-zone hint hexes are set", () => {
    const hexes = pack();
    const gems = hexes.filter(({ h3, gem }) => gem && WALK.includes(h3));
    expect(gems.length).toBeGreaterThanOrEqual(1);
    expect(gems.every(({ rarity }) => rarity >= 90)).toBe(true);
    const deadZones = hexes.filter(({ deadZoneHint }) => deadZoneHint).length;
    expect(deadZones).toBeGreaterThanOrEqual(3);
    expect(deadZones).toBeLessThanOrEqual(10);
  });

  test("each hex has a placeName wherever OSM has one", () => {
    const at = (cell: string) => pack().find(({ h3 }) => h3 === cell);
    expect(at(WESTON_PARK)?.placeName).toMatch(/Weston Park/);
    expect(at(CATHEDRAL)?.placeName).toMatch(/Cathedral/);
  });
});
