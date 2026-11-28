import "server-only";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Loot } from "../../contracts/loot";
import type { MetLocal, PlayerProfile } from "../../contracts/player-profile";
import { getOrCreatePlayer, type Db } from "@/server/db";
import { requirePlayer } from "@/server/player";

export type ProfileDeps = {
  db: Db;
  catalogue: LocalCatalogue;
};

/** Shown until players can choose a name. */
const DEFAULT_DISPLAY_NAME = "Walker";

type FindRow = { local_id: string; h3: string; met_at: Date | string };
type LootRow = { kind: "badge" | "item"; loot_id: string; name: string };

function isoDate(value: Date | string): string {
  return new Date(value).toISOString().slice(0, 10);
}

/** Builds the collection for a player: each Local met (first meeting wins) and every loot drop, oldest first. */
export async function getPlayerProfile(db: Db, catalogue: LocalCatalogue, playerId: string): Promise<PlayerProfile> {
  const finds = await db.query<FindRow>(
    `select local_id, h3, coalesce(taken_at, created_at) as met_at
       from finds
      where player_id = $1 and local_id is not null
      order by coalesce(taken_at, created_at), created_at`,
    [playerId],
  );
  const lootRows = await db.query<LootRow>(
    "select kind, loot_id, name from loot where player_id = $1 order by created_at, id",
    [playerId],
  );

  const locals: MetLocal[] = [];
  const seen = new Set<string>();
  for (const find of finds) {
    if (seen.has(find.local_id)) continue;
    const entry = catalogue.find((candidate) => candidate.id === find.local_id);
    if (!entry) continue;
    seen.add(find.local_id);
    locals.push({
      localId: entry.id,
      kind: entry.kind,
      name: entry.name,
      family: entry.family,
      // The player's own hex: their profile is only ever returned to them (AGENTS.md P1).
      stamp: { date: isoDate(find.met_at), gridRef: find.h3 },
    });
  }

  const loot: Loot[] = lootRows.map((row) => ({ kind: row.kind, id: row.loot_id, name: row.name }));
  return { id: playerId, displayName: DEFAULT_DISPLAY_NAME, locals, loot };
}

/**
 * Handles GET /api/me: identifies the player from `X-Device-Id` (401 without it) and returns
 * their `PlayerProfile`, every Local they have met and the loot those Locals dropped.
 */
export async function handleGetMe(req: Request, deps: ProfileDeps): Promise<Response> {
  const caller = requirePlayer(req);
  if (caller instanceof Response) return caller;
  const player = await getOrCreatePlayer(deps.db, caller.deviceId);
  const profile = await getPlayerProfile(deps.db, deps.catalogue, player.id);
  return Response.json(profile, { headers: { "Cache-Control": "no-store" } });
}
