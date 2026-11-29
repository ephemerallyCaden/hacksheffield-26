import { areNeighborCells, cellToLatLng, getResolution, greatCircleDistance } from "h3-js";
import { describe, expect, it } from "vitest";
import { ABROAD, demoClusters, UK_CITIES } from "./clusters.mjs";

const CITIES = new Map([...UK_CITIES, ...ABROAD].map(([name, lat, lng]) => [name, [lat, lng] as [number, number]]));
const KEYS = Array.from({ length: 30 }, (_, i) => `player-${i}`);

describe("the demo players' clusters across the UK and abroad (#451)", () => {
  it("are deterministic res-7 hex clusters, each joined up round its city", () => {
    expect(demoClusters("SteelCityStroller", 3)).toEqual(demoClusters("SteelCityStroller", 3));
    expect(demoClusters("SteelCityStroller", 3)).toHaveLength(3);
    expect(demoClusters("Tinsley Toni", 0)).toEqual([]);
    for (const key of KEYS) {
      for (const { city, cells } of demoClusters(key, 3)) {
        const centre = CITIES.get(city);
        if (!centre) throw new Error(`${city} isn't a cluster city`);
        expect(cells.length).toBeGreaterThanOrEqual(3);
        expect(new Set(cells).size).toBe(cells.length);
        for (const cell of cells) {
          expect(getResolution(cell), cell).toBe(7);
          expect(greatCircleDistance(cellToLatLng(cell), centre, "km"), `${cell} is round ${city}`).toBeLessThan(15);
          expect(cells.some((other) => other !== cell && areNeighborCells(cell, other)), `${cell} touches its cluster`).toBe(true);
        }
      }
    }
  });

  it("spread over many UK cities and a few abroad across the demo players", () => {
    const cities = new Set(KEYS.flatMap((key) => demoClusters(key, 3).map(({ city }) => city)));
    expect(UK_CITIES.filter(([name]) => cities.has(name)).length).toBeGreaterThanOrEqual(8);
    expect(ABROAD.filter(([name]) => cities.has(name)).length).toBeGreaterThanOrEqual(2);
  });
});
