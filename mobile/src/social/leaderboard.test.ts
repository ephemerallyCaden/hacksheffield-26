import { describe, expect, it } from "vitest";
import { Leaderboard } from "../../../contracts/leaderboard";
import leaderboardJson from "../../../fixtures/leaderboard/demo.v1.json";
import { initialLeaderboard, leaderboardReducer, type LeaderboardRow, type LeaderboardState } from "./leaderboard";

const BOARD = Leaderboard.parse(leaderboardJson);
/** Sharrow Vale Sam, fourth by XP: the player using this phone, as `PlayerProfile.id` names them. */
const ME = BOARD.entries[3]!.playerId;

function rowsOf(state: LeaderboardState): LeaderboardRow[] {
  expect(state.status).toBe("ready");
  return state.status === "ready" ? state.rows : [];
}

describe("the leaderboard (#371)", () => {
  it("lists every player ranked by XP with rank, display name, level, title, XP and local status, and highlights the current player", () => {
    const loaded = leaderboardReducer(initialLeaderboard, { type: "loaded", board: { kind: "leaderboard", entries: BOARD.entries }, me: ME });
    const rows = rowsOf(loaded);
    expect(rows.map((row) => [row.rank, row.displayName, row.level, row.title, row.xp, row.localStatus])).toEqual(
      BOARD.entries.map((entry, i) => [i + 1, entry.displayName, entry.level, entry.title, `${entry.xp} XP`, entry.localStatus]),
    );
    // Sheffield Legend stands above Sheffield Local, which stands above Newcomer (`Progression.localStatus`).
    expect(rows.map((row) => row.standing)).toEqual([2, 2, 1, 1, 1, 1, 0, 0]);
    expect(rows.filter((row) => row.you).map((row) => row.playerId)).toEqual([ME]);
    expect(rows[3]!.label).toBe("4th, Sharrow Vale Sam (you), level 7 Architect-Naturalist, 1300 XP, Sheffield Local");

    const anonymous = leaderboardReducer(initialLeaderboard, { type: "loaded", board: { kind: "leaderboard", entries: BOARD.entries }, me: null });
    expect(rowsOf(anonymous).some((row) => row.you)).toBe(false);
  });

  it("opens loading, shows an error with Try again when the fetch fails or times out (C2), and Try again loads again", () => {
    expect(initialLeaderboard).toEqual({ status: "loading" });
    const timedOut = leaderboardReducer(initialLeaderboard, { type: "loaded", board: { kind: "timeout" }, me: ME });
    expect(timedOut).toEqual({ status: "error", message: "The leaderboard took too long to answer." });
    const offline = leaderboardReducer(initialLeaderboard, { type: "loaded", board: { kind: "network" }, me: ME });
    expect(offline).toEqual({ status: "error", message: "Couldn’t reach the leaderboard." });
    expect(leaderboardReducer(timedOut, { type: "retry" })).toEqual({ status: "loading" });
  });
});
