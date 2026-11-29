import "server-only";
import type { District } from "../../contracts/district";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Db } from "@/server/db";

/**
 * Where the social routes read players from: the database, or (`{ fixtures: true }`) the recorded players under
 * `DEMO_MODE=fixtures` with no `DATABASE_URL` (AGENTS.md C2).
 */
export type SocialDeps = { db: Db; catalogue: LocalCatalogue; districts: readonly District[] } | { fixtures: true };

/** The social routes' source of players, from `process.env`. */
export async function socialDeps(): Promise<SocialDeps> {
  throw new Error("not implemented");
}

/** Handles GET /api/leaderboard?limit=N: a `Leaderboard` of the top players by XP. */
export async function handleGetLeaderboard(req: Request, deps: SocialDeps): Promise<Response> {
  void req;
  void deps;
  throw new Error("not implemented");
}

/** Handles GET /api/players/:playerId: that player's `PublicProfile`, or 404. */
export async function handleGetPublicProfile(req: Request, playerId: string, deps: SocialDeps): Promise<Response> {
  void req;
  void playerId;
  void deps;
  throw new Error("not implemented");
}
