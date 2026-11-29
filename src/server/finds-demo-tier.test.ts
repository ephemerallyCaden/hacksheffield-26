import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { FindResult } from "../../contracts/find-result";
import { HexInfoSample } from "../../contracts/hex-info";
import { Progression } from "../../contracts/progression";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handlePostFind } from "@/server/finds";
import { rollTier } from "@/server/progression";

const ROOT = path.join(import.meta.dirname, "..", "..");
const read = (relativePath: string): unknown => JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
const catalogue = parseCatalogue(read("catalogue/locals.v1.json"));
const progression = Progression.parse(read("fixtures/progression/default.v1.json"));
const hexes = HexInfoSample.parse(read("fixtures/rarity/sample.v1.json"));
const NAMED = hexes.filter((hex) => hex.placeName !== null).sort((a, b) => b.rarity - a.rarity)[0]!;

const SECRET = "test-shared-secret";
const DEMO = { DEMO_MODE: "fixtures", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000", APP_SHARED_SECRET: SECRET };
const LIVE = { __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000", APP_SHARED_SECRET: SECRET };
const SNAPSHOT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x18, 0xff, 0xd9]);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const FORCED_LINE = /\[demo\] tier forced: traffic-cone\s*(→|->)\s*legendary/;

let db: Db;
let snapshotDir: string;
let sequence = 0;
let logs: string[] = [];

const uuid = (): string => `00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;
const device = (): string => `10000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, "0")}`;

async function find(env: Record<string, string>, seed: number, marker = "traffic-cone") {
  const form = new FormData();
  form.set("clientId", uuid());
  form.set("h3", NAMED.h3);
  form.set("takenAt", "2026-11-28T14:05:00Z");
  form.set("simulated", "true");
  form.set("marker", marker);
  form.set("snapshot", new Blob([SNAPSHOT], { type: "image/jpeg" }), "snapshot.jpg");
  const req = new Request("http://127.0.0.1:3000/api/finds", {
    method: "POST",
    headers: { "X-Device-Id": device(), "X-App-Secret": SECRET },
    body: form,
  });
  const res = await handlePostFind(req, { db, catalogue, env: { ...env, SNAPSHOT_DIR: snapshotDir }, seed });
  return FindResult.parse(await res.json());
}

const natural = (seed: number) =>
  rollTier({ progression, seed, rarity: NAMED.rarity, category: "street-furniture", offline: false });

beforeAll(async () => {
  db = await createMemoryDb();
  await migrate(db);
}, 30_000);

afterAll(async () => {
  await db.close();
});

beforeEach(async () => {
  await resetDb(db);
  snapshotDir = mkdtempSync(path.join(tmpdir(), "finds-demo-tier-"));
  logs = [];
  for (const method of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logs.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg) ?? String(arg))).join(" "));
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(snapshotDir, { recursive: true, force: true });
});

describe("POST /api/finds with DEMO_FORCE_TIER (#329)", () => {
  test("A server-only env var DEMO_FORCE_TIER forces the tier of finds of the listed species, honoured only when DEMO_MODE is set", async () => {
    expect(SEEDS.some((seed) => natural(seed) !== "legendary")).toBe(true);
    for (const seed of SEEDS) {
      const result = await find({ ...DEMO, DEMO_FORCE_TIER: "traffic-cone=legendary" }, seed);
      expect(result.status).toBe("local");
      expect(result.local?.localId).toBe("traffic-cone");
      expect(result.local?.tier).toBe("legendary");
    }
  });

  test("the shipped Grindylow is a legendary find with DEMO_FORCE_TIER=grindylow=legendary (#334)", async () => {
    const seed = SEEDS.find((seed) =>
      rollTier({ progression, seed, rarity: NAMED.rarity, category: "water", offline: false }) !== "legendary",
    )!;
    const baseline = await find(DEMO, seed, "grindylow");
    expect(baseline.status).toBe("local");
    expect(baseline.local?.tier).not.toBe("legendary");

    const result = await find({ ...DEMO, DEMO_FORCE_TIER: "grindylow=legendary" }, seed, "grindylow");
    expect(result.status).toBe("local");
    expect(result.local).toMatchObject({ localId: "grindylow", tier: "legendary" });
  });

  test("Every forced roll writes a server log line, e.g. [demo] tier forced: grindylow → legendary", async () => {
    for (const seed of [1, 2, 3]) await find({ ...DEMO, DEMO_FORCE_TIER: "traffic-cone=legendary" }, seed);
    expect(logs.filter((line) => FORCED_LINE.test(line)).length).toBeGreaterThanOrEqual(3);
  });

  test("Without DEMO_MODE, or for an unlisted species, tiers roll exactly as before; .env.example lists the variable as for filming only", async () => {
    expect(SEEDS.some((seed) => natural(seed) !== "legendary")).toBe(true);
    for (const seed of SEEDS) {
      const unlisted = await find({ ...DEMO, DEMO_FORCE_TIER: "rubber-duck=legendary" }, seed);
      expect(unlisted.local?.tier).toBe(natural(seed));

      const baseline = await find(LIVE, seed);
      const ignored = await find({ ...LIVE, DEMO_FORCE_TIER: "traffic-cone=legendary" }, seed);
      expect(ignored.status).toBe("local");
      expect(ignored.local?.tier).toBe(baseline.local?.tier);
    }
    expect(logs.some((line) => line.includes("[demo] tier forced"))).toBe(false);

    const example = readFileSync(path.join(ROOT, ".env.example"), "utf8").split("\n");
    const at = example.findIndex((line) => /^#?\s*DEMO_FORCE_TIER=/.test(line));
    expect(at).toBeGreaterThan(-1);
    const comment = example
      .slice(0, at)
      .reverse()
      .filter((_, i, lines) => lines.slice(0, i + 1).every((line) => line.startsWith("#")))
      .join("\n");
    expect(comment).toMatch(/film/i);
  });
});
