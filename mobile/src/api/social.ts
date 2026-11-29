import type { LeaderboardEntry } from "../../../contracts/leaderboard";
import type { PublicProfile } from "../../../contracts/public-profile";
import type { ApiClient } from "./client";
import type { ApiError } from "./request";

/** What `GET /api/leaderboard` came back with: the players ranked by XP, or how it failed. */
export type LeaderboardFetch = { kind: "leaderboard"; entries: LeaderboardEntry[] } | ApiError;

/** What `GET /api/players/:playerId` came back with: the player's public profile, `missing` (404), or how it failed. */
export type PlayerFetch = { kind: "player"; profile: PublicProfile } | { kind: "missing" } | ApiError;

/** Fetches the top `limit` players by XP. Never throws; times out after 10 s. */
export async function fetchLeaderboard(client: ApiClient, limit = 50): Promise<LeaderboardFetch> {
  void client;
  void limit;
  throw new Error("not implemented");
}

/** Fetches one player's public profile. Never throws; times out after 10 s. */
export async function fetchPlayer(client: ApiClient, playerId: string): Promise<PlayerFetch> {
  void client;
  void playerId;
  throw new Error("not implemented");
}
