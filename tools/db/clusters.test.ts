import { areNeighborCells, cellToLatLng, getResolution, greatCircleDistance, latLngToCell } from "h3-js";
import { describe, expect, it } from "vitest";
import { PLACES, placeOfArea } from "@/server/places.mjs";
import { ABROAD, demoClusters, travelledClusters, UK_CITIES } from "./clusters.mjs";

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

/** The leaderboard's top five, the first of tools/db/seed-demo.mjs's players. */
const TOP = ["SteelCityStroller", "ginnel_ghost", "Kelham Kat", "RelishTheWalk", "snicket_seeker"];

describe("the top players' clusters across the UK and mainland Europe (#494)", () => {
  it("are deterministic: 10 to 14 joined res-7 clusters apart from one another, each round its own place, whose centre is the only area in it named after a place", () => {
    expect(new Set(PLACES.map(([, lat, lng]) => latLngToCell(lat, lng, 7))).size, "each place has an area of its own").toBe(PLACES.length);
    for (const key of TOP) {
      const clusters = travelledClusters(key);
      expect(travelledClusters(key), `${key}, again`).toEqual(clusters);
      expect(clusters.length, key).toBeGreaterThanOrEqual(10);
      expect(clusters.length, key).toBeLessThanOrEqual(14);
      expect(new Set(clusters.map(({ city }) => city)).size, `${key}: a different place each`).toBe(clusters.length);
      const all = clusters.flatMap(({ cells }) => cells);
      expect(new Set(all).size, `${key}: clusters apart`).toBe(all.length);
      for (const { city, cells } of clusters) {
        expect(placeOfArea(cells[0]!), `${key}: ${city}'s centre`).toBe(city);
        expect(cells.slice(1).filter((cell) => placeOfArea(cell) !== undefined), `${key}: ${city} covers no other place's centre`).toEqual([]);
        expect(cells.length, `${key}: ${city}`).toBeGreaterThanOrEqual(2);
        for (const cell of cells) {
          expect(getResolution(cell), cell).toBe(7);
          expect(cells.some((other) => other !== cell && areNeighborCells(cell, other)), `${cell} touches ${city}'s cluster`).toBe(true);
        }
      }
    }
    expect(travelledClusters(TOP[0]!)).not.toEqual(travelledClusters(TOP[1]!));
  });
});
