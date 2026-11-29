import { cellToParent, gridDisk, latLngToCell } from "h3-js";
import { describe, expect, test } from "vitest";
import { MapLayers } from "../../contracts/map-layers";
import cathedralWalk from "../../fixtures/tracks/cathedral-walk.json";
import boardJson from "../../mobile/assets/map/demo-board.json";
import exploredSeed from "../../mobile/assets/map/explored-seed.json";
import { DEMO_BOUNDS } from "../../mobile/src/map/board";
import { handleGetMap } from "@/server/map";

const SEED: string[] = exploredSeed;
const seeded = new Set(SEED);
const BOARD = boardJson.hexes.map((hex) => hex.h3);
/** The hexes the walk (#492) reveals: every one on the Cathedral route after the Diamond, where it starts. */
const [START, ...WALKED_CELLS] = new Set(cathedralWalk.map(({ lat, lng }) => latLngToCell(lat, lng, 9)));
const WALKED = new Set(WALKED_CELLS);
const DEMO_ENV = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };

/** The hint and dead-zone hexes the server gives the board: the phone asks for them over DEMO_BOUNDS. */
async function boardLayers(): Promise<MapLayers> {
  const request = new Request(`http://127.0.0.1:3000/api/map?bbox=${DEMO_BOUNDS.join(",")}`);
  const res = await handleGetMap(request, { env: DEMO_ENV, root: process.cwd() });
  expect(res.status).toBe(200);
  return MapLayers.parse(await res.json());
}

describe("the explored seed, mobile/assets/map/explored-seed.json (#396)", () => {
  test("The seed is contiguous neighbourhoods, not scattered cells: every seeded cell has a seeded neighbour and the seed spans at least 10 res-7 districts (#484)", () => {
    const lonely = SEED.filter((cell) => !gridDisk(cell, 1).some((next) => next !== cell && seeded.has(next)));

    expect(lonely).toEqual([]);
    expect(new Set(SEED.map((cell) => cellToParent(cell, 7))).size).toBeGreaterThanOrEqual(10);
  });

  test("The seed includes every board hex except the walk's hexes after its start (#492) and the board's hint and dead-zone hexes", async () => {
    const { hints, deadZones } = await boardLayers();
    const unexplored = new Set([...WALKED, ...hints, ...deadZones]);

    expect(BOARD.filter((cell) => seeded.has(cell)).sort()).toEqual(BOARD.filter((cell) => !unexplored.has(cell)).sort());
    expect(SEED.filter((cell) => unexplored.has(cell)), "no walk, hint or dead-zone hex is seeded").toEqual([]);
    expect(seeded.has(START), "the Diamond, where the walk starts, is").toBe(true);
    expect(hints.some((cell) => BOARD.includes(cell)), "the board has hint hexes for its bubbles").toBe(true);
  });
});
