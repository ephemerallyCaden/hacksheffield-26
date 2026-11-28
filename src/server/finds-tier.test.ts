import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gridDisk } from "h3-js";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { FindResult } from "../../contracts/find-result";
import { HexInfoSample } from "../../contracts/hex-info";
import { Progression } from "../../contracts/progression";
import { Tier } from "../../contracts/tier";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, migrate, type Db } from "@/server/db";
import { handlePostFind } from "@/server/finds";
import { rollTier } from "@/server/progression";

const ROOT = path.join(import.meta.dirname, "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
const catalogue = parseCatalogue(read("catalogue/locals.v1.json"));
const progression = Progression.parse(read("fixtures/progression/default.v1.json"));
const hexes = HexInfoSample.parse(read("fixtures/rarity/sample.v1.json"));

const NAMED = hexes.find((hex) => hex.placeName !== null)!;
const PLACE = NAMED.placeName!;
/** A cell next to the sample's hexes but outside it, so it has no place name. */
const UNNAMED_H3 = gridDisk(NAMED.h3, 3).find((cell) => !hexes.some((hex) => hex.h3 === cell))!;
const SECRET = "test-shared-secret";
const ENV = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000", APP_SHARED_SECRET: SECRET };
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);

let db: Db;
let snapshotDir: string;
let sequence = 0;

const uuid = (): string => `00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;
const device = (): string => `10000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;

type Find = { deviceId?: string; h3?: string; marker?: string; offline?: boolean; seed?: number };

async function find({ deviceId = device(), h3 = NAMED.h3, marker = "traffic-cone", offline, seed }: Find = {}) {
  const form = new FormData();
  form.set("clientId", uuid());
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
  const res = await handlePostFind(req, { db, catalogue, env: { ...ENV, SNAPSHOT_DIR: snapshotDir }, seed });
  const text = await res.text();
  return { text, result: FindResult.parse(JSON.parse(text)) };
}

beforeEach(async () => {
  db = await createMemoryDb();
  await migrate(db);
  snapshotDir = mkdtempSync(path.join(tmpdir(), "finds-tier-"));
});

afterEach(async () => {
  await db.close();
  rmSync(snapshotDir, { recursive: true, force: true });
});

describe("POST /api/finds tiers and place badges", () => {
  test("The response's local.tier comes from rollTier with the hex's rarity and the injected seed, and each loot item carries a tier", async () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { result } = await find({ seed });
      expect(result.local?.tier).toBe(
        rollTier({ progression, seed, rarity: NAMED.rarity, category: "street-furniture", offline: false }),
      );
      expect(result.local?.loot.length).toBeGreaterThan(0);
      for (const item of result.local?.loot ?? []) expect(Tier.safeParse(item.tier).success).toBe(true);
    }
  });

  test("Given offline: true, the Local's tier is one higher than the same roll made online, capped at legendary", async () => {
    let checkedBelowTop = false;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const online = (await find({ seed, offline: false })).result.local?.tier;
      const offline = (await find({ seed, offline: true })).result.local?.tier;
      const rank = Tier.options.indexOf(online!);
      expect(offline).toBe(Tier.options[Math.min(rank + 1, Tier.options.length - 1)]);
      if (rank < Tier.options.length - 1) checkedBelowTop = true;
    }
    expect(checkedBelowTop).toBe(true);
  });

  test("Given the player's first Local in a hex with a placeName, the loot includes that place's badge and stamp.place is the place name; a second Local there gets no place badge", async () => {
    const deviceId = device();
    const first = await find({ deviceId, marker: "traffic-cone" });
    expect(first.result.local?.stamp.place).toBe(PLACE);
    const placeBadges = (loot: { kind: string; name: string }[] = []) =>
      loot.filter((item) => item.kind === "badge" && item.name.includes(PLACE));
    expect(placeBadges(first.result.local?.loot)).toHaveLength(1);

    const second = await find({ deviceId, marker: "rubber-duck" });
    expect(second.result.status).toBe("local");
    expect(placeBadges(second.result.local?.loot)).toHaveLength(0);

    const unnamed = await find({ deviceId, h3: UNNAMED_H3 });
    expect(unnamed.result.local?.stamp.place).toBeUndefined();
  });

  test("No response includes the hex's rarity score or gem flag", async () => {
    const { text } = await find({ seed: 3 });
    expect(text).not.toMatch(/rarity|"gem"|deadZone|items"/i);
    // Rarity is a number and the response carries none, so it cannot leak under any key.
    const numbers: number[] = [];
    JSON.parse(text, (_key, value: unknown) => {
      if (typeof value === "number") numbers.push(value);
      return value;
    });
    expect(numbers).toEqual([]);
  });
});
