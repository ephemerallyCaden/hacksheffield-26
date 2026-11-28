import "server-only";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Db } from "@/server/db";

export type ProfileDeps = {
  db: Db;
  catalogue: LocalCatalogue;
};

/**
 * Handles GET /api/me: identifies the player from `X-Device-Id` (401 without it) and returns
 * their `PlayerProfile`, every Local they have met and the loot those Locals dropped.
 */
export async function handleGetMe(_req: Request, _deps: ProfileDeps): Promise<Response> {
  throw new Error("not implemented");
}
