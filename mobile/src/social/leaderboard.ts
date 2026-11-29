import type { LeaderboardEntry } from "../../../contracts/leaderboard";
import { Progression } from "../../../contracts/progression";
import progressionJson from "../../../fixtures/progression/default.v1.json";
import type { ApiClient } from "../api/client";
import type { LeaderboardFetch } from "../api/social";
import type { ApiError } from "../api/request";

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

/** The entries as rows, in the server's order (most XP first), with the phone's player marked. */
function rowsOf(entries: readonly LeaderboardEntry[], me: string | null): LeaderboardRow[] {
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
      label: `${ordinal(rank)}, ${name}, level ${entry.level} ${entry.title}, ${xp}, ${entry.localStatus}`,
    };
  });
}

export function leaderboardReducer(state: LeaderboardState, action: LeaderboardAction): LeaderboardState {
  switch (action.type) {
    case "retry":
      return { status: "loading" };
    case "loaded": {
      const { board, me } = action;
      if (board.kind !== "leaderboard") return { status: "error", message: ERROR_MESSAGES[board.kind] };
      return { status: "ready", rows: rowsOf(board.entries, me) };
    }
    default:
      return state;
  }
}

/** The last board the leaderboard showed and the phone's player then, kept while the app runs (#413). */
export type LeaderboardCache = { kept: { entries: LeaderboardEntry[]; me: string | null } | null };

export function openLeaderboard(cache: LeaderboardCache): LeaderboardState {
  throw new Error(`not implemented: ${String(cache)}`);
}

export async function refreshLeaderboard(cache: LeaderboardCache, client: ApiClient): Promise<LeaderboardAction> {
  throw new Error(`not implemented: ${String(cache)} ${client.baseUrl}`);
}
