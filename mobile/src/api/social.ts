import { Leaderboard, type LeaderboardEntry } from "../../../contracts/leaderboard";
import { PublicProfile } from "../../../contracts/public-profile";
import type { ApiClient } from "./client";
import { request, type ApiError } from "./request";

/** What `GET /api/leaderboard` came back with: the players ranked by XP, or how it failed. */
export type LeaderboardFetch = { kind: "leaderboard"; entries: LeaderboardEntry[] } | ApiError;

/** What `GET /api/players/:playerId` came back with: the player's public profile, `missing` (404), or how it failed. */
export type PlayerFetch = { kind: "player"; profile: PublicProfile } | { kind: "missing" } | ApiError;

/** Fetches the top `limit` players by XP. Never throws; times out after 10 s. */
export async function fetchLeaderboard(client: ApiClient, limit = 50): Promise<LeaderboardFetch> {
  const answer = await request(client, "leaderboard fetch", `/api/leaderboard?limit=${limit}`, { method: "GET" }, Leaderboard);
  if (answer.kind === "ok") return { kind: "leaderboard", entries: answer.data.entries };
  if (answer.kind === "expected") return { kind: "invalid" };
  return answer;
}

/**
 * Fetches one player's public profile. Only the strict `PublicProfile` gets through, so the app never shows more than
 * the contract gives: res-7 areas, never a res-9 hex or a position (P1). Never throws; times out after 10 s.
 */
export async function fetchPlayer(client: ApiClient, playerId: string): Promise<PlayerFetch> {
  const path = `/api/players/${encodeURIComponent(playerId)}`;
  const answer = await request(client, "player fetch", path, { method: "GET", expected: 404 }, PublicProfile);
  if (answer.kind === "ok") return { kind: "player", profile: answer.data };
  if (answer.kind === "expected") return { kind: "missing" };
  return answer;
}
