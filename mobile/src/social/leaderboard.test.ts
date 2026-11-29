import { afterEach, describe, expect, it, vi } from "vitest";
import { Leaderboard } from "../../../contracts/leaderboard";
import leaderboardJson from "../../../fixtures/leaderboard/demo.v1.json";
import type { ApiClient } from "../api/client";
import {
  initialLeaderboard,
  leaderboardReducer,
  openLeaderboard,
  refreshLeaderboard,
  type LeaderboardCache,
  type LeaderboardRow,
  type LeaderboardState,
} from "./leaderboard";

const BOARD = Leaderboard.parse(leaderboardJson);
/** Sharrow Vale Sam, fourth by XP: the player using this phone, as `PlayerProfile.id` names them. */
const ME = BOARD.entries[3]!.playerId;
/** The board a little later: Sam has climbed to the top. */
const RISEN: Leaderboard = { entries: [{ ...BOARD.entries[3]!, xp: 3100 }, ...BOARD.entries.filter((_, i) => i !== 3)] };

/** A client whose `fetch` answers each call with the next board, or drops the connection at "offline". */
function clientAnswering(...answers: Array<Leaderboard | "offline">): ApiClient {
  const backing = new Map([["locals.deviceId", "0b6c1f4e-2d3a-4c5b-8e9f-1a2b3c4d5e6f"]]);
  const fetch = async () => {
    const next = answers.shift();
    if (next === undefined || next === "offline") throw new TypeError("Network request failed");
    return Response.json(next);
  };
  return {
    baseUrl: "http://127.0.0.1:3000",
    fetch: fetch as unknown as typeof globalThis.fetch,
    store: {
      getItem: async (key) => backing.get(key) ?? null,
      setItem: async (key, value) => {
        backing.set(key, value);
      },
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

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

  it("coming back from a player's profile shows the list at once, kept and refreshed quietly in the background, not a loading screen again (#413)", async () => {
    for (const method of ["log", "warn", "error"] as const) vi.spyOn(console, method).mockImplementation(() => {});
    const cache: LeaderboardCache = { kept: null };
    const client = clientAnswering(BOARD, RISEN, "offline");
    const names = (state: LeaderboardState) => rowsOf(state).map((row) => row.displayName);

    let state = openLeaderboard(cache);
    expect(state).toEqual({ status: "loading" });
    state = leaderboardReducer(state, await refreshLeaderboard(cache, client));
    expect(names(state)).toEqual(BOARD.entries.map((entry) => entry.displayName));

    // Back from a profile: the same list at once, while a fresh one is fetched.
    state = openLeaderboard(cache);
    expect(state).toMatchObject({ status: "ready", refreshing: true });
    expect(names(state)).toEqual(BOARD.entries.map((entry) => entry.displayName));
    state = leaderboardReducer(state, await refreshLeaderboard(cache, client));
    expect(state).toMatchObject({ status: "ready", refreshing: false });
    expect(names(state)).toEqual(RISEN.entries.map((entry) => entry.displayName));

    // Back again with no signal: the newest list stays, with no error.
    state = openLeaderboard(cache);
    expect(names(state)).toEqual(RISEN.entries.map((entry) => entry.displayName));
    state = leaderboardReducer(state, await refreshLeaderboard(cache, client));
    expect(state).toMatchObject({ status: "ready", refreshing: false });
    expect(names(state)).toEqual(RISEN.entries.map((entry) => entry.displayName));
  });
});
