import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { FindResult } from "../../contracts/find-result";
import { HexInfoSample } from "../../contracts/hex-info";
import { PlayerProfile } from "../../contracts/player-profile";
import { Progression } from "../../contracts/progression";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handlePostFind } from "@/server/finds";
import { handleGetMe } from "@/server/profile";

const ROOT = path.join(import.meta.dirname, "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
const catalogue = parseCatalogue(read("catalogue/locals.v1.json"));
const progression = Progression.parse(read("fixtures/progression/default.v1.json"));
const hexes = HexInfoSample.parse(read("fixtures/rarity/sample.v1.json"));

const NAMED = hexes.find((hex) => hex.placeName !== null)!;
const [HEX_A, HEX_B] = hexes;
const SECRET = "test-shared-secret";
const ENV = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000", APP_SHARED_SECRET: SECRET };
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);

let db: Db;
let snapshotDir: string;
let sequence = 0;

const uuid = (): string => `00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;
const device = (): string => `30000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;

type Find = { deviceId: string; clientId?: string; h3?: string; marker?: string; offline?: boolean; seed?: number };

async function find({ deviceId, clientId = uuid(), h3 = HEX_A!.h3, marker = "traffic-cone", offline, seed = 1 }: Find) {
  const form = new FormData();
  form.set("clientId", clientId);
  form.set("h3", h3);
  form.set("takenAt", "2026-11-28T14:05:00Z");
  form.set("simulated", "true");
  form.set("marker", marker);
  if (offline !== undefined) form.set("offline", String(offline));
  form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
  const req = new Request("http://127.0.0.1:3000/api/finds", {
    method: "POST",
    headers: { "X-Device-Id": deviceId, "X-App-Secret": SECRET },
    body: form,
  });
  const res = await handlePostFind(req, {
    db,
    catalogue,
    env: { ...ENV, SNAPSHOT_DIR: snapshotDir },
    seed,
    now: () => new Date("2026-11-28T14:05:00Z"),
  });
  const raw = await res.text();
  const body: unknown = JSON.parse(raw);
  expect(FindResult.safeParse(body).error).toBeUndefined();
  return { result: FindResult.parse(body), raw };
}

async function me(deviceId: string) {
  const res = await handleGetMe(new Request("http://127.0.0.1:3000/api/me", { headers: { "X-Device-Id": deviceId } }), {
    db,
    catalogue,
  });
  expect(res.status).toBe(200);
  const raw = await res.text();
  const body: unknown = JSON.parse(raw);
  expect(PlayerProfile.safeParse(body).error).toBeUndefined();
  return { profile: PlayerProfile.parse(body), raw };
}

beforeAll(async () => {
  db = await createMemoryDb();
  await migrate(db);
}, 30_000);

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await resetDb(db);
  snapshotDir = mkdtempSync(path.join(tmpdir(), "finds-waypoints-"));
});

afterEach(() => {
  rmSync(snapshotDir, { recursive: true, force: true });
});

describe("Waypoints for new Locals, and no loot items (#231)", () => {
  test("Given a new Local, POST /api/finds returns local.waypoints from Progression's Waypoints for its tier, doubled when the find is offline, and GET /api/me shows the new balance", async () => {
    const online = device();
    expect((await me(online)).profile.waypoints ?? 0).toBe(0);
    const first = (await find({ deviceId: online, offline: false })).result;
    expect(first.status).toBe("local");
    const tier = first.local!.tier!;
    expect(first.local!.waypoints).toBe(progression.waypointsPerTier[tier]);
    expect((await me(online)).profile.waypoints).toBe(first.local!.waypoints);

    const second = (await find({ deviceId: online, h3: HEX_B!.h3, marker: "rubber-duck", offline: false, seed: 2 })).result;
    expect(second.status).toBe("local");
    expect(second.local!.waypoints).toBe(progression.waypointsPerTier[second.local!.tier!]);
    expect((await me(online)).profile.waypoints).toBe(first.local!.waypoints! + second.local!.waypoints!);

    const offGrid = device();
    const offline = (await find({ deviceId: offGrid, offline: true })).result;
    expect(offline.status).toBe("local");
    expect(offline.local!.waypoints).toBe(progression.waypointsPerTier[offline.local!.tier!] * progression.offGridMultiplier);
    expect(progression.offGridMultiplier).toBe(2);
    expect((await me(offGrid)).profile.waypoints).toBe(offline.local!.waypoints);
  });

  test("A repeat meeting pays 0 and changes no balance; re-posting the same clientId never pays twice", async () => {
    const deviceId = device();
    const clientId = uuid();
    const first = (await find({ deviceId, clientId })).result;
    expect(first.status).toBe("local");
    const paid = first.local!.waypoints!;
    expect(paid).toBeGreaterThan(0);
    expect((await me(deviceId)).profile.waypoints).toBe(paid);

    const repeat = (await find({ deviceId })).result;
    expect(repeat.status).toBe("local");
    expect(repeat.local?.waypoints ?? 0).toBe(0);
    expect((await me(deviceId)).profile.waypoints).toBe(paid);

    const repost = (await find({ deviceId, clientId })).result;
    expect(repost).toEqual(first);
    expect((await me(deviceId)).profile.waypoints).toBe(paid);
  });

  test("The loot roll drops only badges (family badge on a first family, place badge on a first named place): no item ever appears in a FindResult or in /api/me", async () => {
    const deviceId = device();
    const results = [];
    for (const [i, h3] of [NAMED.h3, HEX_A!.h3, HEX_B!.h3].entries()) {
      for (const marker of ["traffic-cone", "rubber-duck"]) {
        results.push(await find({ deviceId, h3, marker, seed: 10 + i }));
      }
    }
    const firstAtNamed = results[0]!.result;
    expect(firstAtNamed.status).toBe("local");
    const firstLoot = firstAtNamed.local!.loot;
    expect(firstLoot.some((drop) => drop.id === "street-furniture-badge")).toBe(true);
    expect(firstLoot.some((drop) => drop.name.includes(NAMED.placeName!))).toBe(true);

    for (const { result, raw } of results) {
      for (const drop of result.local?.loot ?? []) expect(drop.kind).toBe("badge");
      expect(raw).not.toMatch(/"kind":"item"/);
    }
    const { profile, raw } = await me(deviceId);
    expect(profile.loot.length).toBeGreaterThan(0);
    for (const drop of profile.loot) expect(drop.kind).toBe("badge");
    expect(raw).not.toMatch(/"kind":"item"/);
  });

  test("The balance is stored per player in the database (a migration), and no table gains a latitude or longitude column (P1)", async () => {
    const columns = await db.query<{ table_name: string; column_name: string }>(
      "select table_name, column_name from information_schema.columns where table_schema = 'public'",
    );
    const waypointColumns = columns.filter((column) => column.column_name.includes("waypoint"));
    expect(waypointColumns.length).toBeGreaterThan(0);
    for (const column of columns) {
      expect(column.column_name).not.toMatch(/(^|_)(lat|lng|lon|latitude|longitude)($|_)/);
    }

    const a = device();
    const b = device();
    const paid = (await find({ deviceId: a })).result.local!.waypoints!;
    expect(paid).toBeGreaterThan(0);
    expect((await me(a)).profile.waypoints).toBe(paid);
    expect((await me(b)).profile.waypoints ?? 0).toBe(0);
  });
});
