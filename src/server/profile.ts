import "server-only";
import { z } from "zod";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Loot } from "../../contracts/loot";
import type { MetLocal, PlayerProfile } from "../../contracts/player-profile";
import { CATEGORY_ROLE, Role } from "../../contracts/role";
import type { Tier } from "../../contracts/tier";
import { getOrCreatePlayer, type Db } from "@/server/db";
import { osGridRefOfCell } from "@/server/gridref";
import { requirePlayer } from "@/server/player";
import { loadProgression } from "@/server/progression";
import { equippedOf, ownedCosmetics } from "@/server/shop";
import { levelFor, titleFor } from "@/server/xp";

export type ProfileDeps = {
  db: Db;
  catalogue: LocalCatalogue;
};

/** Shown until players can choose a name. */
export const DEFAULT_DISPLAY_NAME = "Walker";

type FindRow = { local_id: string; h3: string; met_at: Date | string; tier: Tier | null; result: unknown };
type LootRow = { kind: "badge"; loot_id: string; name: string };

/** The tier shown for a Local met before finds had tiers (#58): the lowest. */
export const UNTIERED: Tier = "common";

/** The part of a find's stored `FindResult` the collection reads: the place line its pop-out showed. */
const StoredPlaceLore = z.object({ local: z.object({ placeLore: z.string().min(1) }) });

/** The part of a find's stored `FindResult` the stamp reads: the named place the find was in. */
const StoredPlace = z.object({ local: z.object({ stamp: z.object({ place: z.string().min(1) }) }) });

function isoDate(value: Date | string): string {
  return new Date(value).toISOString().slice(0, 10);
}

/** A stored find result, which the driver returns as an object or as JSON text (as in finds.ts). */
function storedResult(result: unknown): unknown {
  return typeof result === "string" ? JSON.parse(result) : result;
}

/** The place line of a stored find result. */
function placeLoreOf(result: unknown): string | undefined {
  const stored = StoredPlaceLore.safeParse(storedResult(result));
  return stored.success ? stored.data.local.placeLore : undefined;
}

/** The named place of a stored find result, if the find was in one. */
function placeOf(result: unknown): string | undefined {
  const stored = StoredPlace.safeParse(storedResult(result));
  return stored.success ? stored.data.local.stamp.place : undefined;
}

/** A player's progression so far: their total XP, how many Locals of each role they've met, and where. */
export type Progress = {
  xp: number;
  roleCounts: Record<Role, number>;
  met: { localId: string; h3: string }[];
};

/** Sums the XP and role counts of every Local the player has met (every meeting counts; misses don't). */
export async function getProgress(db: Db, catalogue: LocalCatalogue, playerId: string): Promise<Progress> {
  const rows = await db.query<{ local_id: string; h3: string; xp: number | string }>(
    "select local_id, h3, xp from finds where player_id = $1 and local_id is not null",
    [playerId],
  );
  const roleCounts = Object.fromEntries(Role.options.map((role) => [role, 0])) as Record<Role, number>;
  let xp = 0;
  for (const row of rows) {
    xp += Number(row.xp);
    const entry = catalogue.find((candidate) => candidate.id === row.local_id);
    if (entry) roleCounts[CATEGORY_ROLE[entry.family]] += 1;
  }
  return { xp, roleCounts, met: rows.map((row) => ({ localId: row.local_id, h3: row.h3 })) };
}

/** Builds the collection for a player: each Local met, with the tier and place line of its first meeting, every badge (oldest first), and their XP, level, title and Waypoints balance. */
export async function getPlayerProfile(db: Db, catalogue: LocalCatalogue, playerId: string): Promise<PlayerProfile> {
  const finds = await db.query<FindRow>(
    `select local_id, h3, coalesce(taken_at, created_at) as met_at, tier, result
       from finds
      where player_id = $1 and local_id is not null
      order by coalesce(taken_at, created_at), created_at`,
    [playerId],
  );
  const lootRows = await db.query<LootRow>(
    "select kind, loot_id, name from loot where player_id = $1 order by created_at, id",
    [playerId],
  );

  const timesMet = new Map<string, number>();
  for (const find of finds) timesMet.set(find.local_id, (timesMet.get(find.local_id) ?? 0) + 1);

  const locals: MetLocal[] = [];
  const seen = new Set<string>();
  let untiered = 0;
  for (const find of finds) {
    if (seen.has(find.local_id)) continue;
    const entry = catalogue.find((candidate) => candidate.id === find.local_id);
    if (!entry) continue;
    seen.add(find.local_id);
    if (!find.tier) untiered += 1;
    const placeLore = placeLoreOf(find.result);
    const place = placeOf(find.result);
    locals.push({
      localId: entry.id,
      kind: entry.kind,
      name: entry.name,
      family: entry.family,
      tier: find.tier ?? UNTIERED,
      stamp: { date: isoDate(find.met_at), gridRef: osGridRefOfCell(find.h3), ...(place ? { place } : {}) },
      timesMet: timesMet.get(entry.id) ?? 1,
      ...(placeLore ? { placeLore } : {}),
    });
  }
  if (untiered > 0) console.info(`[profile] ${untiered} met Local(s) from before tiers: shown as ${UNTIERED}`);

  const loot: Loot[] = lootRows.map((row) => ({ kind: row.kind, id: row.loot_id, name: row.name }));
  const { xp, roleCounts } = await getProgress(db, catalogue, playerId);
  const { level } = levelFor({ progression: await loadProgression(), totalXp: xp, xpGained: 0 });
  const [balance] = await db.query<{ waypoints: number | string }>("select waypoints from players where id = $1", [
    playerId,
  ]);
  return {
    id: playerId,
    displayName: DEFAULT_DISPLAY_NAME,
    locals,
    loot,
    xp,
    level,
    title: titleFor(roleCounts),
    roleCounts,
    waypoints: Number(balance?.waypoints ?? 0),
    cosmetics: await ownedCosmetics(db, playerId),
    equipped: await equippedOf(db, playerId),
  };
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
