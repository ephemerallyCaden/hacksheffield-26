import { latLngToCell, uncompactCells } from "h3-js";
import { describe, expect, test } from "vitest";
import type { City } from "../../../contracts/city";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import { SHEFFIELD, cityCompletion } from "./city";

/** A city of one res-7 cell, the Weston Park district: 49 res-9 cells. */
const WESTON_PARK: City = { name: "Weston Park", osmRelation: 1, queried: "2026-11-29", total: 49, cells: ["8719420cbffffff"] };
const PARK_CELLS = uncompactCells(WESTON_PARK.cells, 9);
const CATHEDRAL_CELLS = uncompactCells(["8719420c9ffffff"], 9);
const WALKED = new Set(demoWalk.map(({ lat, lng }) => latLngToCell(lat, lng, 9)));
const MANCHESTER = latLngToCell(53.4808, -2.2426, 9);

const reveal = (count: number) => new Set(PARK_CELLS.slice(0, count));
const label = (count: number) => cityCompletion(reveal(count), WESTON_PARK).label;

describe("city completion (#298)", () => {
  test("cityCompletion returns the share of the city's res-9 cells that are revealed: the demo walk's 4 hexes of Sheffield's 3,936", () => {
    expect(cityCompletion(WALKED, SHEFFIELD)).toEqual({ revealed: 4, total: 3936, share: 4 / 3936, label: "0.1%" });
  });

  test("Revealed cells outside the city don't count", () => {
    const revealed = new Set([...PARK_CELLS.slice(0, 4), ...CATHEDRAL_CELLS, MANCHESTER]);

    expect(cityCompletion(revealed, WESTON_PARK)).toEqual({ revealed: 4, total: 49, share: 4 / 49, label: "8.1%" });
  });

  test("Below 10% the label shows one decimal, rounded down", () => {
    expect([label(0), label(1), label(4)]).toEqual(["0.0%", "2.0%", "8.1%"]);
  });

  test("From 10% the label shows whole numbers, rounded down", () => {
    expect([label(5), label(24), label(49)]).toEqual(["10%", "48%", "100%"]);
  });
});
