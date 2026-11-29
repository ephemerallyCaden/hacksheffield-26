import { cellToChildren, latLngToCell, uncompactCells } from "h3-js";
import { describe, expect, test } from "vitest";
import sheffield from "../fixtures/city/sheffield.v1.json";
import { City } from "./city";
import { FIXTURE_CONTRACTS } from "./registry";

const WESTON_PARK = "8719420cbffffff";
const VALID = { name: "Weston Park", osmRelation: 1, queried: "2026-11-29", total: 49, cells: [WESTON_PARK] };

describe("City (#298)", () => {
  test("City is a contract: a name, its OSM relation, the query date and its res-9 cells as a compacted H3 set with their count, registered with a fixture", () => {
    expect(City.safeParse(VALID).success).toBe(true);
    expect(City.safeParse({ ...VALID, total: 48 }).success).toBe(false);
    expect(City.safeParse({ ...VALID, total: 1, cells: [cellToChildren(WESTON_PARK, 10)[0]] }).success).toBe(false);
    expect(City.safeParse({ ...VALID, total: 50, cells: [WESTON_PARK, cellToChildren(WESTON_PARK, 9)[0]] }).success).toBe(false);
    expect(City.safeParse({ ...VALID, lat: 53.38 }).success).toBe(false);
    expect(FIXTURE_CONTRACTS).toContainEqual({ dir: "city", schema: City });
  });

  test("fixtures/city/sheffield.v1.json is the City of Sheffield's OSM boundary filled to res 9: the Cathedral in, Manchester out", () => {
    const city = City.parse(sheffield);
    const cells = new Set(uncompactCells(city.cells, 9));

    expect(city).toMatchObject({ name: "Sheffield", osmRelation: 106956, total: 3936 });
    expect(cells.has("8919420c973ffff")).toBe(true);
    expect(cells.has(latLngToCell(53.4808, -2.2426, 9))).toBe(false);
  });
});
