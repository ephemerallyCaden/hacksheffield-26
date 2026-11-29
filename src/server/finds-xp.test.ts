import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { FindResult } from "../../contracts/find-result";
import { HexInfoSample } from "../../contracts/hex-info";
import { PlayerProfile } from "../../contracts/player-profile";
import { Progression } from "../../contracts/progression";
import { CATEGORY_ROLE } from "../../contracts/role";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handlePostFind } from "@/server/finds";
import { handleGetMe } from "@/server/profile";
import { rollTier } from "@/server/progression";
import { levelFor, titleFor } from "@/server/xp";

const ROOT = path.join(import.meta.dirname, "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
const catalogue = parseCatalogue(read("catalogue/locals.v1.json"));
const progression = Progression.parse(read("fixtures/progression/default.v1.json"));
const hexes = HexInfoSample.parse(read("fixtures/rarity/sample.v1.json"));

const [HEX_A, HEX_B] = hexes;
const SECRET = "test-shared-secret";
const ENV = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000", APP_SHARED_SECRET: SECRET };
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);
const DEVICE_ID = "20000000-0000-4000-8000-000000000001";
const CONE_ROLE = CATEGORY_ROLE["street-furniture"];

let db: Db;
let snapshotDir: string;
let sequence = 0;

const uuid = (): string => `00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;

async function find({ h3 = HEX_A!.h3, marker = "traffic-cone", seed = 1 }: { h3?: string; marker?: string; seed?: number } = {}) {
  const form = new FormData();
  form.set("clientId", uuid());
  form.set("h3", h3);
  form.set("takenAt", "2026-11-28T14:05:00Z");
  form.set("simulated", "true");
  form.set("marker", marker);
  form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
  const req = new Request("http://127.0.0.1:3000/api/finds", {
    method: "POST",
    headers: { "X-Device-Id": DEVICE_ID, "X-App-Secret": SECRET },
    body: form,
  });
  const res = await handlePostFind(req, {
    db,
    catalogue,
    env: { ...ENV, SNAPSHOT_DIR: snapshotDir },
    seed,
    now: () => new Date("2026-11-28T14:05:00Z"),
  });
  const body: unknown = await res.json();
  expect(FindResult.safeParse(body).error).toBeUndefined();
  return FindResult.parse(body);
}

async function me(): Promise<unknown> {
  const res = await handleGetMe(new Request("http://127.0.0.1:3000/api/me", { headers: { "X-Device-Id": DEVICE_ID } }), {
    db,
    catalogue,
  });
  expect(res.status).toBe(200);
  return res.json();
}

/** A seed that rolls the same tier for the cone in both hexes, so only the repeat changes the XP. */
function seedWithSameTier(): number {
  for (let seed = 1; seed < 1000; seed++) {
    const tierIn = (rarity: number) =>
      rollTier({ progression, seed, rarity, category: "street-furniture", offline: false });
    if (tierIn(HEX_A!.rarity) === tierIn(HEX_B!.rarity)) return seed;
  }
  throw new Error("no seed rolls the same tier in both hexes");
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
  snapshotDir = mkdtempSync(path.join(tmpdir(), "finds-xp-"));
});

afterEach(() => {
  rmSync(snapshotDir, { recursive: true, force: true });
});

describe("XP, level-up and title (#68)", () => {
  test("A new Local's FindResult carries xpGained, totalXp, level, levelUp, role, roleCount, title and titleChanged, and validates against the contract", async () => {
    const result = await find();
    expect(result.status).toBe("local");
    const local = result.local!;

    expect(local.xpGained).toBeGreaterThan(0);
    expect(local.totalXp).toBe(local.xpGained);
    const expected = levelFor({ progression, totalXp: local.totalXp!, xpGained: local.xpGained! });
    expect(local.level).toBe(expected.level);
    expect(local.levelUp).toBe(expected.levelUp);
    expect(local.role).toBe(CONE_ROLE);
    expect(local.roleCount).toBe(1);
    expect(local.title).toBe(titleFor({ [CONE_ROLE]: 1 }));
    expect(local.titleChanged).toBe(true);
  });

  test("GET /api/me returns xp, level, title and roleCounts, and validates against PlayerProfile", async () => {
    const first = await find();
    const body = await me();
    expect(PlayerProfile.safeParse(body).error).toBeUndefined();
    const profile = PlayerProfile.parse(body);

    expect(profile.xp).toBe(first.local!.totalXp);
    expect(profile.level).toBe(levelFor({ progression, totalXp: profile.xp!, xpGained: 0 }).level);
    expect(profile.title).toBe(titleFor({ [CONE_ROLE]: 1 }));
    expect(profile.roleCounts).toMatchObject({ [CONE_ROLE]: 1 });
  });

  test("The same species again, in the same hex or a new one, gives less XP than the first time", async () => {
    const seed = seedWithSameTier();
    const first = await find({ h3: HEX_A!.h3, seed });
    expect(first.status).toBe("local");
    const firstXp = first.local!.xpGained!;
    expect(firstXp).toBeGreaterThan(0);

    const repeat = await find({ h3: HEX_A!.h3, seed });
    expect(repeat.status).toBe("local");
    expect(repeat.local!.xpGained!).toBeLessThan(firstXp);
    expect(PlayerProfile.parse(await me()).xp).toBe(firstXp + repeat.local!.xpGained!);

    const again = await find({ h3: HEX_B!.h3, seed });
    expect(again.status).toBe("local");
    expect(again.local!.xpGained!).toBeLessThan(firstXp);
    expect(again.local!.totalXp).toBe(firstXp + repeat.local!.xpGained! + again.local!.xpGained!);
  });
});
