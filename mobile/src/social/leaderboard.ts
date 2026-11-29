import type { LeaderboardEntry } from "../../../contracts/leaderboard";
import { Progression } from "../../../contracts/progression";
import progressionJson from "../../../fixtures/progression/default.v1.json";
import type { ApiClient } from "../api/client";
import { cachedProfile } from "../api/profile-cache";
import type { ApiError } from "../api/request";
import type { Equipped } from "../api/shop";
import { fetchLeaderboard, type LeaderboardFetch } from "../api/social";
import { avatarOf, type AvatarSpec } from "./avatar";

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
  /** Their bust (#439): their own look, or for the phone's player, what they're wearing. */
  avatar: AvatarSpec;
  /** Everything the row says, for accessibility. */
  label: string;
};

/** What the leaderboard screen shows. `refreshing`: the rows are the kept list, and a fresh one is on its way (#413). */
export type LeaderboardState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; rows: LeaderboardRow[]; refreshing: boolean };

/**
 * `me` is the phone's player (`PlayerProfile.id`), or null when the profile couldn't be had, and `equipped` what that
 * profile says they're wearing, when it says.
 */
export type LeaderboardAction = { type: "loaded"; board: LeaderboardFetch; me: string | null; equipped?: Equipped } | { type: "retry" };

/** With nothing kept, the screen opens loading. */
export const initialLeaderboard: LeaderboardState = { status: "loading" };

/** The last good board and the phone's player then (and what they wore), kept while the app runs (#413). */
export type LeaderboardCache = { kept: { entries: LeaderboardEntry[]; me: string | null; equipped?: Equipped } | null };

/** The app's cache: the screen unmounts on the way to a profile, and this keeps its list for the way back. */
export const leaderboardCache: LeaderboardCache = { kept: null };

/** The labels the server gives for the res-7 areas explored, lowest first (`src/server/progression.ts`). */
const STATUSES = Progression.parse(progressionJson).localStatus.map((status) => status.label);

/** How far up the local statuses `label` stands; an unknown label stands with the first. */
export function standingOf(label: string): number {
  return Math.max(0, STATUSES.indexOf(label));
}

const ERROR_MESSAGES: Record<ApiError["kind"], string> = {
  unauthorized: "The leaderboard didn’t accept this phone.",
  server: "The leaderboard had a problem.",
  timeout: "The leaderboard took too long to answer.",
  network: "Couldn’t reach the leaderboard.",
  invalid: "The leaderboard’s answer couldn’t be read.",
};

/** 1 → "1st", 12 → "12th", 22 → "22nd". */
function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** The entries as rows, in the server's order (most XP first), with the phone's player marked and dressed in `equipped`. */
function rowsOf(entries: readonly LeaderboardEntry[], me: string | null, equipped?: Equipped): LeaderboardRow[] {
  return entries.map((entry, i) => {
    const rank = i + 1;
    const you = entry.playerId === me;
    const xp = `${entry.xp} XP`;
    const name = you ? `${entry.displayName} (you)` : entry.displayName;
    return {
      playerId: entry.playerId,
      rank,
      displayName: entry.displayName,
      level: entry.level,
      title: entry.title,
      xp,
      localStatus: entry.localStatus,
      standing: standingOf(entry.localStatus),
      you,
      avatar: avatarOf(entry.playerId, me, equipped),
      label: `${ordinal(rank)}, ${name}, level ${entry.level} ${entry.title}, ${xp}, ${entry.localStatus}`,
    };
  });
}

export function leaderboardReducer(state: LeaderboardState, action: LeaderboardAction): LeaderboardState {
  switch (action.type) {
    case "retry":
      return { status: "loading" };
    case "loaded": {
      const { board, me, equipped } = action;
      if (board.kind === "leaderboard") return { status: "ready", rows: rowsOf(board.entries, me, equipped), refreshing: false };
      if (state.status === "ready") return { ...state, refreshing: false };
      return { status: "error", message: ERROR_MESSAGES[board.kind] };
    }
    default:
      return state;
  }
}

/** The state the screen opens in: the kept list at once, refreshing in the background, or loading when none is kept. */
export function openLeaderboard(cache: LeaderboardCache): LeaderboardState {
  if (!cache.kept) return initialLeaderboard;
  return { status: "ready", rows: rowsOf(cache.kept.entries, cache.kept.me, cache.kept.equipped), refreshing: true };
}

/**
 * Fetches the board and keeps a good one in `cache` for the next visit. The phone's player is the profile the map saved
 * from `GET /api/me`, which also says what they're wearing; without one, no row is "you". A failed refresh leaves the
 * kept list on screen, with a log line (C2). Never throws.
 */
export async function refreshLeaderboard(cache: LeaderboardCache, client: ApiClient): Promise<LeaderboardAction> {
  const [board, profile] = await Promise.all([fetchLeaderboard(client), cachedProfile(client.store)]);
  const me = profile?.id ?? null;
  const equipped = profile?.equipped;
  if (board.kind === "leaderboard") cache.kept = { entries: board.entries, me, equipped };
  else if (cache.kept) console.warn(`leaderboard: refresh failed (${board.kind}); showing the kept list`);
  return { type: "loaded", board, me, equipped };
}
