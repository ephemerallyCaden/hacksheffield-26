import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { DemoReset } from "../../../../../contracts/demo-reset";
import { FindResult } from "../../../../../contracts/find-result";
import { PlayerProfile } from "../../../../../contracts/player-profile";
import * as reset from "@/app/api/demo/reset/route";
import * as finds from "@/app/api/finds/route";
import * as me from "@/app/api/me/route";
import { getOrCreatePlayer, serverDb, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { seedDemoDevice } from "@/server/demo-seed.mjs";
import { seedDemo } from "../../../../../tools/db/seed-demo.mjs";

const BASE = "http://127.0.0.1:3000";
const SECRET = "test-shared-secret";
/** The demo phone, the one device on DEMO_RESET_DEVICES. */
const PHONE = "5d1c2b3a-4f5e-4d6c-8b7a-9e8f7a6b5c4d";
/** Another player's phone, mid-game too, not on the list. */
const OTHER = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
/** A device given the seeded start and nothing else: what a reset player must look like. */
const FRESH = "c0ffee00-1234-4abc-9def-0123456789ab";
/** The Diamond, where the demo walk ends and the cone is met. */
const DIAMOND_H3 = "8919420cbb7ffff";
const HAT = "weston-park-bobble-hat";
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);

/** The tables that hold a player's rows, each with its column naming the player. */
const PLAYER_TABLES = {
  players: "id",
  finds: "player_id",
  loot: "player_id",
  player_cosmetics: "player_id",
  equipped_cosmetics: "player_id",
  purchases: "player_id",
} as const;

let db: Db;
let snapshotDir: string;
let sequence = 0;
const logged: string[] = [];

/** Deterministic, unique UUIDs for client ids. */
function uuid(): string {
  sequence += 1;
  return `00000000-0000-4000-8000-${sequence.toString(16).padStart(12, "0")}`;
}

/** The server's environment, with Reset to demo start's two variables as given (unset when undefined). */
function stubServerEnv({ enabled, devices }: { enabled?: string; devices?: string } = {}): void {
  vi.stubEnv("DEMO_MODE", "fixtures");
  vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://127.0.0.1:3000");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("APP_SHARED_SECRET", SECRET);
  vi.stubEnv("SNAPSHOT_DIR", snapshotDir);
  vi.stubEnv("DEMO_RESET_ENABLED", enabled);
  vi.stubEnv("DEMO_RESET_DEVICES", devices);
}

/** Debug → Reset to demo start, as the phone posts it: its identity headers, and no body unless given. */
function postReset(deviceId: string | null, { secret = SECRET, body }: { secret?: string | null; body?: unknown } = {}) {
  const headers = new Headers();
  if (deviceId) headers.set("X-Device-Id", deviceId);
  if (secret) headers.set("X-App-Secret", secret);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const init = { method: "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) };
  return reset.POST(new Request(`${BASE}/api/demo/reset`, init));
}

/** Interact on the cone at the Diamond, as the phone posts it: a live find. */
async function interactWithCone(deviceId: string): Promise<FindResult> {
  const form = new FormData();
  form.set("clientId", uuid());
  form.set("h3", DIAMOND_H3);
  form.set("takenAt", "2026-11-29T15:05:00Z");
  form.set("simulated", "true");
  form.set("marker", "traffic-cone");
  form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
  const headers = { "X-Device-Id": deviceId, "X-App-Secret": SECRET };
  const res = await finds.POST(new Request(`${BASE}/api/finds`, { method: "POST", headers, body: form }));
  expect(res.status).toBe(200);
  return FindResult.parse(await res.json());
}

/** A phone after a run of the demo: the seeded start (#398), then a live find of the cone, and a hat bought and worn. */
async function playedTheDemo(deviceId: string): Promise<void> {
  await seedDemoDevice(db, deviceId);
  expect(await interactWithCone(deviceId)).toMatchObject({ status: "local", local: { localId: "traffic-cone", repeat: false } });
  const { id } = await getOrCreatePlayer(db, deviceId);
  await db.query("insert into player_cosmetics (player_id, cosmetic_id) values ($1, $2)", [id, HAT]);
  await db.query("insert into equipped_cosmetics (player_id, slot, cosmetic_id) values ($1, 'hat', $2)", [id, HAT]);
  await db.query("insert into purchases (player_id, client_id, cosmetic_id, status) values ($1, $2, $3, 'bought')", [id, uuid(), HAT]);
}

async function profileOf(deviceId: string): Promise<PlayerProfile> {
  const res = await me.GET(new Request(`${BASE}/api/me`, { headers: { "X-Device-Id": deviceId } }));
  expect(res.status).toBe(200);
  return PlayerProfile.parse(await res.json());
}

/** Every row of the players' tables, all but `playerId`'s own when given, in a stable order. */
async function rowsBesides(playerId: string | null): Promise<Record<string, unknown[]>> {
  const rows: Record<string, unknown[]> = {};
  for (const [table, owner] of Object.entries(PLAYER_TABLES)) {
    rows[table] = await db.query(`select * from ${table} t where $1::uuid is null or t.${owner} <> $1::uuid order by t::text`, [
      playerId,
    ]);
  }
  return rows;
}

beforeAll(async () => {
  snapshotDir = mkdtempSync(path.join(tmpdir(), "demo-reset-snapshots-"));
  stubServerEnv();
  db = await serverDb();
}, 30_000);

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(snapshotDir, { recursive: true, force: true });
});

beforeEach(async () => {
  stubServerEnv();
  await resetDb(db);
  logged.length = 0;
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(" "));
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/demo/reset: Debug → Reset to demo start's server gate (#510, C6)", () => {
  test("The reset route is off by default: unless DEMO_RESET_ENABLED=1 it answers 404 and changes nothing, even for an allowlisted device with the app's secret; .env.example has placeholder lines for both variables", async () => {
    await playedTheDemo(PHONE);
    const before = await rowsBesides(null);

    for (const enabled of [undefined, "0", "true"]) {
      stubServerEnv({ enabled, devices: PHONE });
      expect((await postReset(PHONE)).status, `DEMO_RESET_ENABLED=${enabled ?? "(unset)"}`).toBe(404);
    }
    expect(await rowsBesides(null), "nothing changed").toEqual(before);

    const example = readFileSync(path.join(process.cwd(), ".env.example"), "utf8");
    expect(example).toMatch(/^#? ?DEMO_RESET_ENABLED=/m);
    expect(example).toMatch(/^#? ?DEMO_RESET_DEVICES=/m);
    expect(example, "the example never turns it on").not.toMatch(/^DEMO_RESET_ENABLED=1/m);
  });

  test("A device that isn't in DEMO_RESET_DEVICES is refused with 403, and every device is while the list is empty; nothing changes", async () => {
    await playedTheDemo(PHONE);
    await playedTheDemo(OTHER);
    const before = await rowsBesides(null);

    stubServerEnv({ enabled: "1", devices: PHONE });
    expect((await postReset(OTHER)).status, "not on the list").toBe(403);
    stubServerEnv({ enabled: "1" });
    expect((await postReset(PHONE)).status, "DEMO_RESET_DEVICES unset").toBe(403);
    expect(await rowsBesides(null), "nothing changed").toEqual(before);
  });

  test("A wrong or missing app secret is refused with 401, even for an allowlisted device, as is a missing device id and a server with no secret set; nothing changes", async () => {
    await playedTheDemo(PHONE);
    const before = await rowsBesides(null);

    stubServerEnv({ enabled: "1", devices: PHONE });
    expect((await postReset(PHONE, { secret: "wrong-secret" })).status, "a wrong secret").toBe(401);
    expect((await postReset(PHONE, { secret: null })).status, "no secret").toBe(401);
    expect((await postReset(null)).status, "no device id").toBe(401);
    vi.stubEnv("APP_SHARED_SECRET", undefined);
    expect((await postReset(PHONE)).status, "APP_SHARED_SECRET unset on the server").toBe(401);
    expect(await rowsBesides(null), "nothing changed").toEqual(before);
  });

  test("An allowlisted reset deletes the calling device's own finds, loot, cosmetics, equipped items and Waypoints and re-seeds the demo history, so the cone drops its badge again; it touches no other player's rows, ignores a player named in the body, and never returns or logs a device id or the secret", async () => {
    stubServerEnv({ enabled: "1", devices: `${PHONE}, ${FRESH}` });
    await seedDemo(db);
    await playedTheDemo(PHONE);
    await playedTheDemo(OTHER);
    const seededStart = await seedDemoDevice(db, FRESH);
    const start = await profileOf(FRESH);
    const phone = await getOrCreatePlayer(db, PHONE);
    const other = await getOrCreatePlayer(db, OTHER);
    const before = await rowsBesides(phone.id);
    logged.length = 0;

    const res = await postReset(PHONE, { body: { playerId: other.id, deviceId: OTHER } });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(DemoReset.parse(JSON.parse(text)), "what re-seeding wrote").toEqual(seededStart);
    for (const value of [PHONE, OTHER, FRESH, SECRET]) {
      expect(text, "the response").not.toContain(value);
      expect(logged.join("\n"), "the server log").not.toContain(value);
    }

    expect({ ...(await profileOf(PHONE)), id: start.id }, "back at the seeded start, Waypoints included").toEqual(start);
    const bought = await db.query<{ cosmetic_id: string }>("select cosmetic_id from purchases where player_id = $1", [phone.id]);
    expect(bought, "no purchases left").toEqual([]);
    expect(await rowsBesides(phone.id), "no other player's rows changed").toEqual(before);

    const cone = await interactWithCone(PHONE);
    expect(cone).toMatchObject({ status: "local", local: { localId: "traffic-cone", repeat: false } });
    expect(cone.local!.loot.map((loot) => loot.id), "the cone drops its badge again").toContain("street-furniture-badge");
  });
});
