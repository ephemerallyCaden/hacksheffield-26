import { latLngToCell } from "h3-js";
import { describe, expect, test } from "vitest";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import { boardCells, DEMO_BOUNDS, hexOverlay } from "./board";

describe("the demo board (#16)", () => {
  test("The map's hex overlay covers the demo area: the 21 res-9 cells that overlap the demo bbox, including every hex the demo walk crosses", () => {
    const cells = boardCells(DEMO_BOUNDS);
    const walked = new Set(demoWalk.map(({ lat, lng }) => latLngToCell(lat, lng, 9)));

    expect(new Set(cells).size).toBe(21);
    expect(cells.length).toBe(21);
    for (const cell of walked) expect(cells).toContain(cell);
  });

  test("Revealed hexes show on the map: one closed hex polygon per board cell, filled only where revealed", () => {
    const cells = boardCells(DEMO_BOUNDS);
    const revealed = new Set([cells[0], cells[5]]);

    const overlay = hexOverlay(cells, revealed);

    expect(overlay.features.map((f) => f.id)).toEqual(cells);
    for (const feature of overlay.features) {
      const ring = feature.geometry.coordinates[0];
      expect(ring).toHaveLength(7);
      expect(ring[ring.length - 1]).toEqual(ring[0]);
      expect(feature.properties.revealed).toBe(revealed.has(String(feature.id)));
    }
  });
});
