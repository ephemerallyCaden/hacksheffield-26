// The demo device's past finds (#398): the demo phone's player starts mid-game, with a level, a title, a journal of
// Locals, their badges and Waypoints, while every other device starts fresh. `npm run db:seed-demo -- --device <id>`
// (tools/db/seed-demo.mjs) writes them to Postgres; under DEMO_MODE=fixtures with DEMO_DEVICE_ID set, the in-memory
// database gets them at startup (src/server/db/index.ts). Debug → Reset to demo start (#510, src/server/demo-reset.ts)
// and `npm run demo:reset` (tools/db/demo-reset.mjs) put the phone back at that start. Plain JavaScript so the npm
// scripts can run it with Node alone; types in demo-seed.d.mts.
//
// The history leaves the live demo something new: none of its Locals is the cone, the duck or the plant or of their
// families, and none of its hexes is in a res-7 area of the demo board (Weston Park and the Diamond, the Cathedral,
// Broomhall), so the demo find still drops its family and place badges. Each seeded find is marked `finds.demo` and
// stores only its res-9 hex (AGENTS.md P1).
import "server-only";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cellToParent } from "h3-js";

const AREA_RESOLUTION = 7;
/** A device id as contracts/device-id.ts `isDeviceId` accepts it: the phone's `X-Device-Id`, a UUID. */
const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENDCLIFFE_PARK = "89194276513ffff";
const MEERSBROOK_PARK = "89194239293ffff";
const CROOKES = "89194276487ffff";
const HILLSBOROUGH_PARK = "8919420c84fffff";
const ATTERCLIFFE = "8919423b2c7ffff";
const NORFOLK_PARK = "89194239447ffff";
const MANOR_LODGE = "8919423948bffff";
const GRAVES_PARK = "891942393c7ffff";
const FIRTH_PARK = "8919420cd93ffff";

/** The demo device's finds, oldest first: the Local met, its tier, the res-9 hex it was met in, and when. */
const HISTORY = [
  ["tree", "common", ENDCLIFFE_PARK, "2026-11-14T10:20:00Z"],
  ["wildlife", "uncommon", MEERSBROOK_PARK, "2026-11-14T11:05:00Z"],
  ["heritage-building", "uncommon", MEERSBROOK_PARK, "2026-11-15T13:40:00Z"],
  ["independent-shopfront", "common", CROOKES, "2026-11-16T15:10:00Z"],
  ["hidden-path", "rare", CROOKES, "2026-11-17T12:30:00Z"],
  ["cat", "uncommon", HILLSBOROUGH_PARK, "2026-11-18T16:00:00Z"],
  ["industrial-relic", "rare", ATTERCLIFFE, "2026-11-19T11:15:00Z"],
  ["street-art-mural", "uncommon", ATTERCLIFFE, "2026-11-20T14:25:00Z"],
  ["viewpoint", "uncommon", NORFOLK_PARK, "2026-11-21T15:45:00Z"],
  ["plaque", "common", MANOR_LODGE, "2026-11-22T10:50:00Z"],
  ["tree", "common", ENDCLIFFE_PARK, "2026-11-23T09:35:00Z"],
  ["bridge", "uncommon", GRAVES_PARK, "2026-11-24T13:20:00Z"],
  ["statue-monument", "common", GRAVES_PARK, "2026-11-25T14:55:00Z"],
  ["signposts", "common", FIRTH_PARK, "2026-11-26T12:10:00Z"],
  ["cat", "common", HILLSBOROUGH_PARK, "2026-11-27T16:30:00Z"],
];

/** Reads a JSON file at a path from the project root. */
export function readJson(file) {
  return JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"));
}

/** A find's XP by the Progression rules, as src/server/xp.ts `xpFor` computes it. */
export function xpOf(progression, tier, { isNewFamily, isNewArea, repeatsOfSpecies }) {
  const decayed = progression.xpPerTier[tier] * progression.repeatDecay ** repeatsOfSpecies;
  const bonus = 1 + (isNewFamily ? progression.newFamilyBonus : 0) + (isNewArea ? progression.newAreaBonus : 0);
  return Math.round(decayed * bonus);
}

/**
 * The demo device's finds as rows, each with the XP and Waypoints it earned as POST /api/finds pays them
 * (src/server/finds.ts), and the family badge each family's first Local dropped.
 */
function historyRows() {
  const catalogue = readJson("catalogue/locals.v1.json");
  const progression = readJson("fixtures/progression/default.v1.json");
  const met = [];
  const rows = { finds: [], badges: [] };
  for (const [localId, tier, h3, takenAt] of HISTORY) {
    const { family } = catalogue.find((entry) => entry.id === localId);
    const area = cellToParent(h3, AREA_RESOLUTION);
    const repeatsOfSpecies = met.filter((earlier) => earlier.localId === localId).length;
    const isNewFamily = !met.some((earlier) => earlier.family === family);
    const isNewArea = !met.some((earlier) => earlier.area === area);
    met.push({ localId, family, area });

    const id = randomUUID();
    rows.finds.push({
      id,
      client_id: randomUUID(),
      h3,
      local_id: localId,
      taken_at: takenAt,
      tier,
      xp: xpOf(progression, tier, { isNewFamily, isNewArea, repeatsOfSpecies }),
      waypoints: repeatsOfSpecies === 0 ? progression.waypointsPerTier[tier] : 0,
    });
    if (!isNewFamily) continue;
    const { name } = catalogue.find((entry) => entry.kind === "family" && entry.family === family);
    rows.badges.push({ find_id: id, loot_id: `${family}-badge`, name: `${name} Badge`, tier, created_at: takenAt });
  }
  return rows;
}

/** Deletes the seeded finds of `playerId` (every player's when null) and their badges, and takes back their Waypoints. */
async function removeHistory(tx, playerId) {
  const seeded = "finds.demo and ($1::uuid is null or finds.player_id = $1::uuid)";
  await tx.query(`delete from loot using finds where loot.find_id = finds.id and ${seeded}`, [playerId]);
  const [row] = await tx.query(
    `with removed as (delete from finds where ${seeded} returning player_id, waypoints),
          paid as (select player_id, sum(waypoints) as waypoints from removed group by player_id),
          refunded as (
            update players set waypoints = greatest(0, players.waypoints - paid.waypoints)
              from paid where players.id = paid.player_id
          )
     select count(*)::int as finds from removed`,
    [playerId],
  );
  return row.finds;
}

function checkDeviceId(deviceId) {
  if (!DEVICE_ID.test(deviceId)) throw new Error("The demo device id must be the phone's X-Device-Id, a UUID");
}

/** The player of a real device id, created if new; its row stays locked until `tx` ends, as a find's does (#465). */
async function playerOf(tx, deviceId) {
  const [player] = await tx.query(
    `insert into players (device_id) values ($1)
     on conflict (device_id) do update set device_id = excluded.device_id
     returning id`,
    [deviceId],
  );
  return player;
}

/** Gives a player the demo device's past finds and the badges they dropped, and adds their Waypoints to its balance. */
async function seedHistory(tx, playerId) {
  const rows = historyRows();
  await tx.query(
    `insert into finds (id, player_id, client_id, h3, local_id, taken_at, created_at, tier, xp, waypoints, demo)
     select id, $2, client_id, h3, local_id, taken_at, taken_at, tier, xp, waypoints, true
       from jsonb_to_recordset($1::text::jsonb)
         as t(id uuid, client_id uuid, h3 text, local_id text, taken_at timestamptz, tier text, xp integer,
              waypoints integer)`,
    [JSON.stringify(rows.finds), playerId],
  );
  await tx.query(
    `insert into loot (player_id, find_id, kind, loot_id, name, tier, created_at)
     select $2, find_id, 'badge', loot_id, name, tier, created_at
       from jsonb_to_recordset($1::text::jsonb)
         as t(find_id uuid, loot_id text, name text, tier text, created_at timestamptz)`,
    [JSON.stringify(rows.badges), playerId],
  );
  const waypoints = rows.finds.reduce((sum, find) => sum + find.waypoints, 0);
  await tx.query("update players set waypoints = waypoints + $2 where id = $1", [playerId, waypoints]);
  return { finds: rows.finds.length, badges: rows.badges.length, waypoints };
}

/**
 * Gives the player of a real device id (created if new) the demo device's past finds, replacing any it was seeded
 * before, and adds their Waypoints to its balance.
 */
export async function seedDemoDevice(db, deviceId) {
  checkDeviceId(deviceId);
  return db.transaction(async (tx) => {
    const player = await playerOf(tx, deviceId);
    await removeHistory(tx, player.id);
    return seedHistory(tx, player.id);
  });
}

/**
 * Puts the player of a real device id (created if new) back at the demo start (#510): deletes every find it has,
 * seeded or its own, their badges, the cosmetics it owns and wears, its purchases and its Waypoints, then gives it the
 * demo device's past finds again. Every statement is scoped to that one player, so no other player's rows change.
 */
export async function resetDemoDevice(db, deviceId) {
  checkDeviceId(deviceId);
  return db.transaction(async (tx) => {
    const player = await playerOf(tx, deviceId);
    const own = [player.id];
    await tx.query("delete from equipped_cosmetics where player_id = $1", own);
    await tx.query("delete from player_cosmetics where player_id = $1", own);
    await tx.query("delete from purchases where player_id = $1", own);
    await tx.query("delete from loot where player_id = $1", own);
    await tx.query("delete from finds where player_id = $1", own);
    await tx.query("update players set waypoints = 0 where id = $1", own);
    return seedHistory(tx, player.id);
  });
}

/** Deletes every seeded device's past finds and their badges, takes back their Waypoints, and counts the finds. */
export async function removeDemoDevices(db) {
  return db.transaction((tx) => removeHistory(tx, null));
}
