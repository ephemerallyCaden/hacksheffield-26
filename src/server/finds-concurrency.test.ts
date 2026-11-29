import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { FindResult } from "../../contracts/find-result";
import { HexInfoSample } from "../../contracts/hex-info";
import { Progression } from "../../contracts/progression";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handlePostFind } from "@/server/finds";
import { xpFor } from "@/server/xp";

const ROOT = path.join(import.meta.dirname, "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
const catalogue = parseCatalogue(read("catalogue/locals.v1.json"));
const progression = Progression.parse(read("fixtures/progression/default.v1.json"));
const NAMED = HexInfoSample.parse(read("fixtures/rarity/sample.v1.json")).find((hex) => hex.placeName !== null)!;
const PLACE_BADGE = /^place-/;

const SECRET = "test-shared-secret";
const ENV = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000", APP_SHARED_SECRET: SECRET };
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);

let memoryDb: Db;
let snapshotDir: string;
let sequence = 0;

const uuid = (): string => `00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;
const device = (): string => `46500000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;

type Find = { deviceId: string; marker?: string; h3?: string; seed?: number };

async function find(db: Db, { deviceId, marker = "traffic-cone", h3 = NAMED.h3, seed = 1 }: Find): Promise<FindResult> {
  const form = new FormData();
  form.set("clientId", uuid());
  form.set("h3", h3);
  form.set("takenAt", "2026-11-28T14:05:00Z");
  form.set("simulated", "true");
  form.set("marker", marker);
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
  expect(res.status).toBe(200);
  return FindResult.parse(await res.json());
}

/**
 * The in-memory database, except that each find's transaction waits until both finds have reached theirs: two
 * requests that arrive together, made deterministic. Whatever a find reads before its transaction, it reads before
 * the other find has written anything.
 */
function arrivingTogether(inner: Db): Db {
  let arrived = 0;
  let allArrived = (): void => {};
  const together = new Promise<void>((resolve) => {
    allArrived = resolve;
  });
  return {
    query: <T>(sql: string, params?: unknown[]) => inner.query<T>(sql, params),
    exec: (sql: string) => inner.exec(sql),
    transaction: async <T>(fn: (tx: Db) => Promise<T>) => {
      arrived += 1;
      if (arrived === 2) allArrived();
      await together;
      return inner.transaction(fn);
    },
    close: () => inner.close(),
  };
}

type Statement = { sql: string; params: unknown[]; transaction: number };

/** The in-memory database, logging each statement with the transaction it ran in (0: outside any). */
function recording(inner: Db): { db: Db; statements: Statement[] } {
  const statements: Statement[] = [];
  let opened = 0;
  const wrap = (target: Db, transaction: number): Db => ({
    query: <T>(sql: string, params: unknown[] = []) => {
      statements.push({ sql, params, transaction });
      return target.query<T>(sql, params);
    },
    exec: (sql: string) => {
      statements.push({ sql, params: [], transaction });
      return target.exec(sql);
    },
    transaction: <T>(fn: (tx: Db) => Promise<T>) =>
      target.transaction((tx) => fn(wrap(tx, transaction === 0 ? ++opened : transaction))),
    close: () => target.close(),
  });
  return { db: wrap(inner, 0), statements };
}

beforeAll(async () => {
  memoryDb = await createMemoryDb();
  await migrate(memoryDb);
}, 30_000);

afterAll(async () => {
  await memoryDb.close();
});

beforeEach(async () => {
  await resetDb(memoryDb);
  snapshotDir = mkdtempSync(path.join(tmpdir(), "finds-concurrency-"));
});

afterEach(() => {
  rmSync(snapshotDir, { recursive: true, force: true });
});

describe("Concurrent finds from one player are decided one at a time (#465)", () => {
  test("Given a player with no finds, when two cone finds (different clientIds) are handled concurrently, then exactly one is repeat: false with the family badge and full Waypoints, and the other is repeat: true", async () => {
    const deviceId = device();
    const db = arrivingTogether(memoryDb);

    const results = await Promise.all([find(db, { deviceId, seed: 1 }), find(db, { deviceId, seed: 2 })]);
    const locals = results.map((result) => {
      expect(result.status).toBe("local");
      return result.local!;
    });

    const firsts = locals.filter((local) => local.repeat === false);
    const repeats = locals.filter((local) => local.repeat === true);
    expect(firsts).toHaveLength(1);
    expect(repeats).toHaveLength(1);
    const [first] = firsts;
    expect(first!.loot.map((item) => item.id)).toContain("street-furniture-badge");
    expect(first!.waypoints).toBe(progression.waypointsPerTier[first!.tier!]);
    expect(repeats[0]!.loot).toEqual([]);
    expect(repeats[0]!.waypoints ?? 0).toBe(0);
  });

  test("Given two concurrent finds in the same new place, then the place badge and the new-area XP bonus are awarded once", async () => {
    const deviceId = device();
    const db = arrivingTogether(memoryDb);

    const results = await Promise.all([
      find(db, { deviceId, marker: "traffic-cone", seed: 1 }),
      find(db, { deviceId, marker: "rubber-duck", seed: 2 }),
    ]);
    const locals = results.map((result) => {
      expect(result.status).toBe("local");
      return result.local!;
    });

    const placeBadges = locals.flatMap((local) => local.loot.filter((item) => PLACE_BADGE.test(item.id)));
    expect(placeBadges).toHaveLength(1);

    const newAreaXp = (tier: NonNullable<(typeof locals)[number]["tier"]>, isNewArea: boolean) =>
      xpFor({ progression, tier, isNewFamily: true, isNewArea, repeatsOfSpecies: 0 });
    const withAreaBonus = locals.filter((local) => local.xpGained === newAreaXp(local.tier!, true));
    const withoutAreaBonus = locals.filter((local) => local.xpGained === newAreaXp(local.tier!, false));
    expect(withAreaBonus).toHaveLength(1);
    expect(withoutAreaBonus).toHaveLength(1);
  });

  test("The reads that decide repeat, badges and bonuses, and the writes, happen in one transaction that starts by locking the player's row (select … from players where id = $1 for update)", async () => {
    const LOCKS_PLAYER = /^\s*select\b[\s\S]*\bfrom\s+players\s+where\s+id\s*=\s*\$1\b[\s\S]*\bfor\s+update\b/i;
    const DECIDES = /\bfrom\s+finds\s+where\s+player_id\s*=/i;
    const PAYS = /\b(?:insert\s+into|delete\s+from)\s+loot\b|\bupdate\s+(?:finds|players)\s+set\b/i;
    const deviceId = device();
    const { db, statements } = recording(memoryDb);

    const result = await find(db, { deviceId });
    expect(result.status).toBe("local");
    const [player] = await memoryDb.query<{ id: string }>("select id from players where device_id = $1", [deviceId]);

    const inside = statements.filter((statement) => statement.transaction > 0);
    const outside = statements.filter((statement) => statement.transaction === 0);
    expect(new Set(inside.map((statement) => statement.transaction)).size).toBe(1);
    expect(inside[0]?.sql).toMatch(LOCKS_PLAYER);
    expect(inside[0]?.params).toEqual([player!.id]);
    expect(inside.some((statement) => DECIDES.test(statement.sql))).toBe(true);
    expect(inside.some((statement) => PAYS.test(statement.sql))).toBe(true);
    expect(outside.filter((statement) => DECIDES.test(statement.sql) || PAYS.test(statement.sql))).toEqual([]);
  });
});
