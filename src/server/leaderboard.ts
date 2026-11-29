import "server-only";
import { cellToParent } from "h3-js";
import { z } from "zod";
import type { District } from "../../contracts/district";
import { Leaderboard, type LeaderboardEntry } from "../../contracts/leaderboard";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import type { Progression } from "../../contracts/progression";
import { PublicProfile, type PublicArea, type PublicLocal } from "../../contracts/public-profile";
import { CATEGORY_ROLE, type Role } from "../../contracts/role";
import type { Tier } from "../../contracts/tier";
import { loadCatalogue } from "@/server/catalogue";
import { serverDb, type Db } from "@/server/db";
import { loadEnv } from "@/server/env";
import { loadFixture } from "@/server/fixtures";
import { placeOfArea } from "@/server/places.mjs";
import { DEFAULT_DISPLAY_NAME, UNTIERED } from "@/server/profile";
import { loadProgression } from "@/server/progression";
import { loadShops } from "@/server/shop";
import { levelFor, titleFor } from "@/server/xp";

/** Other players only ever see a find's res-7 area, never its res-9 hex (AGENTS.md P1). */
const AREA_RESOLUTION = 7;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const NO_STORE = { headers: { "Cache-Control": "no-store" } };
const LEADERBOARD_FIXTURE = "leaderboard/demo.v1.json";

type DbDeps = { db: Db; catalogue: LocalCatalogue; districts: readonly District[] };

/**
 * Where the social routes read players from: the database, or (`{ fixtures: true }`) the recorded players under
 * `DEMO_MODE=fixtures` with no `DATABASE_URL` (AGENTS.md C2).
 */
export type SocialDeps = DbDeps | { fixtures: true };

/** A find of a Local: which Local, its tier, and its hex (never shown, only its res-7 parent). */
type FindRow = { local_id: string; h3: string; tier: Tier | null };

function problem(status: number, error: string): Response {
  return Response.json({ error }, { status, ...NO_STORE });
}

/** The social routes' source of players, from `process.env`. */
export async function socialDeps(): Promise<SocialDeps> {
  const env = loadEnv();
  if (env.DEMO_MODE === "fixtures" && !env.DATABASE_URL) return { fixtures: true };
  const [db, catalogue, { districts }] = await Promise.all([serverDb(), loadCatalogue(), loadShops()]);
  return { db, catalogue, districts };
}

/** The label of the highest `Progression.localStatus` threshold the player's areas reach. */
function localStatusFor(progression: Progression, areasExplored: number): string {
  return progression.localStatus.findLast((status) => status.minAreas <= areasExplored)!.label;
}

/**
 * What a player's finds (in the order they were made) add up to: their level, title and local status, each Local met
 * with the tier of its first meeting, and the finds in each res-7 area.
 */
function standingOf(finds: FindRow[], xp: number, catalogue: LocalCatalogue, progression: Progression) {
  const roleCounts: Partial<Record<Role, number>> = {};
  const localsMet = new Map<string, PublicLocal>();
  const areas = new Map<string, number>();
  for (const find of finds) {
    const area = cellToParent(find.h3, AREA_RESOLUTION);
    areas.set(area, (areas.get(area) ?? 0) + 1);
    const entry = catalogue.find((candidate) => candidate.id === find.local_id);
    if (!entry) continue;
    const role = CATEGORY_ROLE[entry.family];
    roleCounts[role] = (roleCounts[role] ?? 0) + 1;
    const met = localsMet.get(entry.id);
    if (met) met.timesMet += 1;
    else localsMet.set(entry.id, { speciesId: entry.id, name: entry.name, tier: find.tier ?? UNTIERED, timesMet: 1 });
  }
  return {
    level: levelFor({ progression, totalXp: xp, xpGained: 0 }).level,
    title: titleFor(roleCounts),
    localStatus: localStatusFor(progression, areas.size),
    localsMet,
    areas,
  };
}

/** The top `limit` players by XP; equal XP goes to the player who started first. */
async function leaderboardOf({ db, catalogue }: DbDeps, limit: number): Promise<LeaderboardEntry[]> {
  const rows = await db.query<{ id: string; display_name: string | null; xp: number } & Partial<FindRow>>(
    `with ranked as (
       select p.id, p.display_name, p.created_at, coalesce(sum(f.xp), 0)::int as xp
         from players p
         left join finds f on f.player_id = p.id and f.local_id is not null
        group by p.id
        order by xp desc, p.created_at, p.id
        limit $1
     )
     select ranked.id, ranked.display_name, ranked.xp, f.local_id, f.h3, f.tier
       from ranked
       left join finds f on f.player_id = ranked.id and f.local_id is not null
      order by ranked.xp desc, ranked.created_at, ranked.id, coalesce(f.taken_at, f.created_at), f.created_at`,
    [limit],
  );
  const players = new Map<string, { displayName: string; xp: number; finds: FindRow[] }>();
  for (const row of rows) {
    let player = players.get(row.id);
    if (!player) {
      player = { displayName: row.display_name ?? DEFAULT_DISPLAY_NAME, xp: Number(row.xp), finds: [] };
      players.set(row.id, player);
    }
    if (row.local_id && row.h3) player.finds.push({ local_id: row.local_id, h3: row.h3, tier: row.tier ?? null });
  }

  const progression = await loadProgression();
  return [...players].map(([playerId, { displayName, xp, finds }]) => {
    const { level, title, localStatus, localsMet, areas } = standingOf(finds, xp, catalogue, progression);
    return { playerId, displayName, level, title, xp, localsMet: localsMet.size, areasExplored: areas.size, localStatus };
  });
}

/** A player's public profile, or null when there is no such player. */
async function profileOf({ db, catalogue, districts }: DbDeps, playerId: string): Promise<PublicProfile | null> {
  if (!z.guid().safeParse(playerId).success) return null;
  const [player] = await db.query<{ display_name: string | null }>("select display_name from players where id = $1", [playerId]);
  if (!player) return null;
  const [finds, badges, progression] = await Promise.all([
    db.query<FindRow & { xp: number | string }>(
      `select local_id, h3, tier, xp
         from finds
        where player_id = $1 and local_id is not null
        order by coalesce(taken_at, created_at), created_at`,
      [playerId],
    ),
    db.query<{ loot_id: string; name: string }>(
      "select loot_id, name from loot where player_id = $1 and kind = 'badge' order by created_at, id",
      [playerId],
    ),
    loadProgression(),
  ]);

  const xp = finds.reduce((sum, find) => sum + Number(find.xp), 0);
  const { level, title, localStatus, localsMet, areas } = standingOf(finds, xp, catalogue, progression);
  return {
    playerId,
    displayName: player.display_name ?? DEFAULT_DISPLAY_NAME,
    level,
    title,
    xp,
    localStatus,
    localsMet: [...localsMet.values()],
    badges: badges.map((badge) => ({ id: badge.loot_id, name: badge.name })),
    areas: [...areas]
      .sort(([a, aFinds], [b, bFinds]) => bFinds - aFinds || a.localeCompare(b))
      .map(([h3, count]): PublicArea => {
        const name = districts.find((district) => district.h3 === h3)?.name ?? placeOfArea(h3);
        return name ? { h3, name, finds: count } : { h3, finds: count };
      }),
  };
}

/** The recorded leaderboard; logged on every use by `loadFixture` (AGENTS.md C2). */
async function fixtureLeaderboard(): Promise<Leaderboard> {
  return (await loadFixture(LEADERBOARD_FIXTURE, Leaderboard)) ?? { entries: [] };
}

/** A recorded player's profile, for the players on the recorded leaderboard only. */
async function fixtureProfile(playerId: string): Promise<PublicProfile | null> {
  const { entries } = await fixtureLeaderboard();
  if (!entries.some((entry) => entry.playerId === playerId)) return null;
  return loadFixture(`public-profile/${playerId}.v1.json`, PublicProfile);
}

/** `?limit=` as a whole number from 1 to MAX_LIMIT (DEFAULT_LIMIT when absent), or null when it isn't one. */
function limitOf(raw: string | null): number | null {
  if (raw === null) return DEFAULT_LIMIT;
  const limit = Number(raw);
  return /^\d+$/.test(raw) && limit >= 1 && limit <= MAX_LIMIT ? limit : null;
}

/** Handles GET /api/leaderboard?limit=N: a `Leaderboard` of the top N players by XP (default 50, at most 100). */
export async function handleGetLeaderboard(req: Request, deps: SocialDeps): Promise<Response> {
  const limit = limitOf(new URL(req.url).searchParams.get("limit"));
  if (limit === null) return problem(400, `limit must be a whole number from 1 to ${MAX_LIMIT}`);
  const entries = "fixtures" in deps ? (await fixtureLeaderboard()).entries.slice(0, limit) : await leaderboardOf(deps, limit);
  return Response.json({ entries } satisfies Leaderboard, NO_STORE);
}

/** Handles GET /api/players/:playerId: that player's `PublicProfile`, or 404 when there is no such player. */
export async function handleGetPublicProfile(req: Request, playerId: string, deps: SocialDeps): Promise<Response> {
  const profile = "fixtures" in deps ? await fixtureProfile(playerId) : await profileOf(deps, playerId);
  if (!profile) return problem(404, "No such player");
  return Response.json(profile satisfies PublicProfile, NO_STORE);
}
