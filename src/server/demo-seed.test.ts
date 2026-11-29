import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cellToParent, getResolution, latLngToCell } from "h3-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { FindRequest } from "../../contracts/find-request";
import { FindResult } from "../../contracts/find-result";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import { PlayerProfile } from "../../contracts/player-profile";
import { Progression } from "../../contracts/progression";
import type { Tier } from "../../contracts/tier";
import { loadCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, openDatabase, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handlePostFind } from "@/server/finds";
import { getHexInfo } from "@/server/hexes";
import { handleGetMe } from "@/server/profile";
import { xpFor } from "@/server/xp";
import { removeDemo, seedDemo } from "../../tools/db/seed-demo.mjs";

const read = (file: string): unknown => JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"));
const PROGRESSION = Progression.parse(read("fixtures/progression/default.v1.json"));
const CONE = FindRequest.parse(read("fixtures/find-request/cone.v1.json"));
/** The demo Interact happens where the simulated walk ends, at the Diamond (DEMO.md, "Fixture lore"). */
const WALK = read("fixtures/tracks/demo-walk.json") as { lat: number; lng: number }[];
const WALK_END = latLngToCell(WALK.at(-1)!.lat, WALK.at(-1)!.lng, 9);
const DIAMOND_DISTRICT = "8719420cbffffff";
const DEMO_SPECIES = ["traffic-cone", "rubber-duck", "potted-plant"];

const DEVICE = "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f";
const OTHER_DEVICE = "2a3b4c5d-6e7f-4a8b-9c0d-1e2f3a4b5c6d";
const SECRET = "test-shared-secret";
const DEMO = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000" };
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);

/** A database migrated for the CLI seed. */
let db: Db;
/** The server's in-memory database under DEMO_MODE=fixtures, opened with and without DEMO_DEVICE_ID. */
let seededAtStartup: Db;
let unseeded: Db;
const startupLogs: string[] = [];
const unseededLogs: string[] = [];
let catalogue: LocalCatalogue;
let snapshotDir: string;

type FindRow = { h3: string; local_id: string; tier: Tier; xp: number };

async function me(database: Db, deviceId: string): Promise<PlayerProfile> {
  const res = await handleGetMe(new Request("http://127.0.0.1:3000/api/me", { headers: { "X-Device-Id": deviceId } }), {
    db: database,
    catalogue,
  });
  expect(res.status).toBe(200);
  return PlayerProfile.parse(await res.json());
}

async function findsOf(database: Db, deviceId: string): Promise<FindRow[]> {
  return database.query<FindRow>(
    `select f.h3, f.local_id, f.tier, f.xp from finds f join players p on p.id = f.player_id
      where p.device_id = $1 order by coalesce(f.taken_at, f.created_at), f.created_at`,
    [deviceId],
  );
}

/** Interact on the cone, as the phone posts it: the cone fixture's find, made at the walk's end. */
async function postCone(database: Db, deviceId: string): Promise<FindResult> {
  const form = new FormData();
  form.set("clientId", CONE.clientId);
  form.set("h3", WALK_END);
  form.set("takenAt", CONE.takenAt);
  form.set("simulated", String(CONE.simulated));
  form.set("marker", CONE.marker);
  form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
  const req = new Request("http://127.0.0.1:3000/api/finds", {
    method: "POST",
    headers: { "X-Device-Id": deviceId, "X-App-Secret": SECRET },
    body: form,
  });
  const res = await handlePostFind(req, {
    db: database,
    catalogue,
    env: { ...DEMO, APP_SHARED_SECRET: SECRET, SNAPSHOT_DIR: snapshotDir },
  });
  expect(res.status).toBe(200);
  return FindResult.parse(await res.json());
}

const familyOf = (localId: string) => catalogue.find((entry) => entry.id === localId)?.family;

beforeAll(async () => {
  [db, seededAtStartup, unseeded] = await Promise.all([
    createMemoryDb().then(async (memory) => {
      await migrate(memory);
      return memory;
    }),
    openDatabase({ env: { DEMO_MODE: "fixtures", DEMO_DEVICE_ID: DEVICE }, log: (line) => startupLogs.push(line) }),
    openDatabase({ env: { DEMO_MODE: "fixtures" }, log: (line) => unseededLogs.push(line) }),
  ]);
  catalogue = await loadCatalogue();
  snapshotDir = mkdtempSync(path.join(tmpdir(), "demo-seed-"));
}, 30_000);

afterAll(async () => {
  await Promise.all([db?.close(), seededAtStartup?.close(), unseeded?.close()]);
  if (snapshotDir) rmSync(snapshotDir, { recursive: true, force: true });
});

describe("the demo device starts mid-game (#398)", () => {
  test("npm run db:seed-demo -- --device <id> gives that device's player about 15 past finds across at least 5 families and at least 4 res-7 areas, with XP, level, title, badges and Waypoints consistent with Progression, so GET /api/me shows level 4 or higher and at least 12 met Locals; npm run db:seed-demo -- --remove deletes them too (tested on PGlite)", async () => {
    await resetDb(db);
    await seedDemo(db, { device: DEVICE });

    const profile = await me(db, DEVICE);
    expect(profile.level).toBeGreaterThanOrEqual(4);
    expect(profile.locals.length).toBeGreaterThanOrEqual(12);
    expect(profile.title).not.toBe("Explorer");

    const finds = await findsOf(db, DEVICE);
    expect(finds.length).toBeGreaterThanOrEqual(13);
    expect(finds.length).toBeLessThanOrEqual(17);
    expect(new Set(finds.map((find) => familyOf(find.local_id))).size, "families").toBeGreaterThanOrEqual(5);
    expect(new Set(finds.map((find) => cellToParent(find.h3, 7))).size, "res-7 areas").toBeGreaterThanOrEqual(4);

    const xp = finds.map((find, i) => {
      const before = finds.slice(0, i);
      return xpFor({
        progression: PROGRESSION,
        tier: find.tier,
        isNewFamily: !before.some((earlier) => familyOf(earlier.local_id) === familyOf(find.local_id)),
        isNewArea: !before.some((earlier) => cellToParent(earlier.h3, 7) === cellToParent(find.h3, 7)),
        repeatsOfSpecies: before.filter((earlier) => earlier.local_id === find.local_id).length,
      });
    });
    expect(finds.map((find) => find.xp), "each find's XP by the Progression rules").toEqual(xp);
    expect(profile.xp).toBe(xp.reduce((sum, earned) => sum + earned, 0));

    const firstMeetings = finds.filter((find, i) => !finds.slice(0, i).some((earlier) => earlier.local_id === find.local_id));
    expect(profile.waypoints, "each Local's first meeting pays its tier's Waypoints").toBe(
      firstMeetings.reduce((sum, find) => sum + PROGRESSION.waypointsPerTier[find.tier], 0),
    );
    const families = [...new Set(finds.map((find) => familyOf(find.local_id)))];
    expect(profile.loot, "each family's badge, from its first Local").toEqual(
      families.map((family) => ({
        kind: "badge",
        id: `${family}-badge`,
        name: `${catalogue.find((entry) => entry.kind === "family" && entry.family === family)!.name} Badge`,
      })),
    );

    const player = await getOrCreatePlayer(db, DEVICE);
    const [ownFind] = await db.query<{ id: string }>(
      "insert into finds (player_id, client_id, h3, local_id, tier, xp, taken_at) values ($1, $2, $3, 'traffic-cone', 'common', 30, '2026-11-29T15:00:00Z') returning id",
      [player.id, CONE.clientId, WALK_END],
    );
    await db.query("insert into loot (player_id, find_id, kind, loot_id, name) values ($1, $2, 'badge', 'street-furniture-badge', 'Kerbkin Badge')", [
      player.id,
      ownFind!.id,
    ]);

    await removeDemo(db);
    const after = await me(db, DEVICE);
    expect(
      { locals: after.locals.map((local) => local.localId), loot: after.loot.map((item) => item.id), xp: after.xp, waypoints: after.waypoints },
      "only the phone's own find is left",
    ).toEqual({ locals: ["traffic-cone"], loot: ["street-furniture-badge"], xp: 30, waypoints: 0 });
  });

  test("Under DEMO_MODE=fixtures with DEMO_DEVICE_ID set, the in-memory database gets the same seed for that device at startup and logs a [demo] line; with it unset nothing is seeded", async () => {
    await resetDb(db);
    await seedDemo(db, { device: DEVICE });
    const fromCli = await me(db, DEVICE);

    const atStartup = await me(seededAtStartup, DEVICE);
    expect(atStartup.locals.length).toBeGreaterThanOrEqual(12);
    expect({ ...atStartup, id: fromCli.id }).toEqual(fromCli);
    expect(startupLogs.filter((line) => line.startsWith("[demo]")), "one [demo] line").toHaveLength(1);

    expect(unseededLogs.filter((line) => line.includes("[demo]"))).toEqual([]);
    const [unseededFinds] = await unseeded.query<{ count: number }>("select count(*)::int as count from finds");
    expect(unseededFinds!.count).toBe(0);
  });

  test("The seed avoids the traffic cone, rubber duck and potted plant species and their families, the Weston Park and the Diamond district (8719420cbffffff) and the board's named places, so the live demo still works: a test seeds the device, then posts the cone fixture find for it, and gets a pop-out with its family and place badges and Waypoints", async () => {
    await resetDb(db);
    await seedDemo(db, { device: DEVICE });

    const finds = await findsOf(db, DEVICE);
    expect(finds.length).toBeGreaterThan(0);
    const demoFamilies = new Set(DEMO_SPECIES.map(familyOf));
    expect(finds.filter((find) => DEMO_SPECIES.includes(find.local_id) || demoFamilies.has(familyOf(find.local_id)))).toEqual([]);
    expect(finds.filter((find) => cellToParent(find.h3, 7) === DIAMOND_DISTRICT)).toEqual([]);
    for (const find of finds) {
      expect((await getHexInfo(find.h3, { env: DEMO })).placeName, `${find.h3} is none of the board's named places`).toBeNull();
    }

    const place = (await getHexInfo(WALK_END, { env: DEMO })).placeName;
    expect(place).not.toBeNull();
    const result = await postCone(db, DEVICE);
    expect(result).toMatchObject({ status: "local", local: { localId: "traffic-cone", repeat: false } });
    expect(result.local!.loot.map(({ id, name }) => ({ id, name }))).toEqual(
      expect.arrayContaining([
        { id: "street-furniture-badge", name: "Kerbkin Badge" },
        expect.objectContaining({ name: `${place} Badge` }),
      ]),
    );
    expect(result.local!.waypoints).toBeGreaterThan(0);
  });

  test("Every other device starts empty, and seeded finds store only res-9 hexes (P1)", async () => {
    const other = await me(seededAtStartup, OTHER_DEVICE);
    expect({ locals: other.locals, loot: other.loot, xp: other.xp, level: other.level, waypoints: other.waypoints }).toEqual({
      locals: [],
      loot: [],
      xp: 0,
      level: 1,
      waypoints: 0,
    });

    await resetDb(db);
    await seedDemo(db, { device: DEVICE });
    const realPlayersWithFinds = await db.query<{ device_id: string }>(
      "select distinct p.device_id from players p join finds f on f.player_id = p.id where not p.demo",
    );
    expect(realPlayersWithFinds.map((row) => row.device_id)).toEqual([DEVICE]);

    for (const database of [db, seededAtStartup]) {
      const hexes = await findsOf(database, DEVICE);
      expect(hexes.length).toBeGreaterThan(0);
      expect(hexes.filter((find) => getResolution(find.h3) !== 9)).toEqual([]);
    }
  });
});
