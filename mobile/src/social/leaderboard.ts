import type { LeaderboardFetch } from "../api/social";

/** A player as the leaderboard lists them. */
export type LeaderboardRow = {
  playerId: string;
  /** 1 for the most XP. */
  rank: number;
  displayName: string;
  level: number;
  title: string;
  /** "3074 XP". */
  xp: string;
  localStatus: string;
  /** How far up `Progression.localStatus` the status stands: 0 for the first ("Newcomer"), which gets no stamp. */
  standing: number;
  /** The player using this phone. */
  you: boolean;
  /** Everything the row says, for accessibility. */
  label: string;
};

/** What the leaderboard screen shows. */
export type LeaderboardState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; rows: LeaderboardRow[] };

/** `me` is the phone's player (`PlayerProfile.id`), or null when the profile couldn't be had. */
export type LeaderboardAction = { type: "loaded"; board: LeaderboardFetch; me: string | null } | { type: "retry" };

/** The screen opens loading. */
export const initialLeaderboard: LeaderboardState = { status: "loading" };

export function leaderboardReducer(state: LeaderboardState, action: LeaderboardAction): LeaderboardState {
  void state;
  void action;
  throw new Error("not implemented");
}
