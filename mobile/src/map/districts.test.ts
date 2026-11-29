import { cellToParent, latLngToCell } from "h3-js";
import { describe, expect, test } from "vitest";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import boardJson from "../../assets/map/demo-board.json";
import type { Board } from "./board";
import { districtCompletion } from "./districts";

const BOARD = (boardJson as Board).hexes.map((hex) => hex.h3);
const WESTON_PARK = "8719420cbffffff";
const CATHEDRAL = "8719420c9ffffff";
const WALKED = new Set(demoWalk.map(({ lat, lng }) => latLngToCell(lat, lng, 9)));

describe("district completion (#236)", () => {
  test("A district with none of its board cells revealed is 0% explored and not charted", () => {
    expect(districtCompletion(WALKED, CATHEDRAL, BOARD)).toEqual({ revealed: 0, total: 19, percent: 0, charted: false });
  });

  test("A partly explored district shows the share of its board cells revealed, and is not charted", () => {
    expect(districtCompletion(WALKED, WESTON_PARK, BOARD)).toEqual({ revealed: 4, total: 22, percent: 18, charted: false });
  });

  test("A district with every board cell revealed is 100% and charted", () => {
    const revealed = new Set(BOARD.filter((cell) => cellToParent(cell, 7) === WESTON_PARK));

    expect(districtCompletion(revealed, WESTON_PARK, BOARD)).toEqual({ revealed: 22, total: 22, percent: 100, charted: true });
  });

  test("A district with no cells on the board is 0% and never charted", () => {
    const elsewhere = latLngToCell(53.4808, -2.2426, 7);

    expect(districtCompletion(WALKED, elsewhere, BOARD)).toEqual({ revealed: 0, total: 0, percent: 0, charted: false });
  });
});
