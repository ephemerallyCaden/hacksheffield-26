import { cellToParent, latLngToCell } from "h3-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import demoWalk from "../../../fixtures/tracks/demo-walk.json";
import boardJson from "../../assets/map/demo-board.json";
import type { Board } from "./board";
import { DEMO_DISTRICTS } from "./districts";
import { nextGoal, type GoalState } from "./nextGoal";

const board = boardJson as Board;
const WESTON_PARK = "8719420cbffffff";
/** The Diamond: where the demo walk ends, in Weston Park's district. */
const DIAMOND = "8919420cbb7ffff";
/** The demo walk's hexes, the Diamond among them: 4 of Weston Park's 22 board cells. */
const WALKED = new Set(demoWalk.map(({ lat, lng }) => latLngToCell(lat, lng, 9)));

/** The player at the Diamond after the demo walk, with nothing stirring and no hints. */
function after(change: Partial<GoalState>): GoalState {
  return { cell: DIAMOND, stirring: null, revealed: WALKED, hints: [], districts: DEMO_DISTRICTS, board, ...change };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the map's next goal (#292)", () => {
  test("The player's hex is stirring: the goal is 'Something stirs here', even with a hint unrevealed", () => {
    const goal = nextGoal(after({ stirring: DIAMOND, hints: ["8919420c94bffff"] }));

    expect(goal).toEqual({ kind: "stir", text: "Something stirs here" });
  });

  test("Else an unrevealed hint hex: 'Something rare sleeps somewhere quiet', with an arrow towards the nearest unrevealed one", () => {
    // A revealed hint one hex to the left, the nearest unrevealed one two hexes up-left, and a farther one to the right.
    const hints = ["8919420c907ffff", "8919420cba3ffff", "8919420c94bffff"];

    expect(nextGoal(after({ hints }))).toEqual({ kind: "hint", text: "Something rare sleeps somewhere quiet", arrow: "↖" });
  });

  test("The arrow points along the board's screen axes, not the compass: a hint two hexes right of the Diamond on the board, though south-east of it on the compass, shows →", () => {
    const goal = nextGoal(after({ hints: ["8919420c963ffff"] }));

    expect(goal).toMatchObject({ kind: "hint", arrow: "→" });
  });

  test("Else the current district's progress: 'Weston Park and the Diamond 4/22 · keep walking'", () => {
    expect(nextGoal(after({}))).toEqual({ kind: "district", text: "Weston Park and the Diamond 4/22 · keep walking" });
  });

  test("Else, with the district charted and every hint revealed: 'Charted. Find a new district'", () => {
    const revealed = new Set(board.hexes.map((hex) => hex.h3).filter((cell) => cellToParent(cell, 7) === WESTON_PARK));

    expect(nextGoal(after({ revealed, hints: ["8919420cba3ffff"] }))).toEqual({ kind: "charted", text: "Charted. Find a new district" });
  });

  test("It's computed on the phone from the revealed hexes, hints and districts: nothing is sent to the server", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const goal = nextGoal(after({ hints: ["8919420c963ffff"] }));

    expect(goal.text).toBe("Something rare sleeps somewhere quiet");
    expect(fetch).not.toHaveBeenCalled();
  });
});
