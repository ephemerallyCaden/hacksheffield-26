import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { FindResult } from "../../../../contracts/find-result";
import { HexInfoSample } from "../../../../contracts/hex-info";
import { PlayerProfile } from "../../../../contracts/player-profile";
import { Progression } from "../../../../contracts/progression";
import * as route from "@/app/api/me/route";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handlePostFind } from "@/server/finds";
import { handleGetMe } from "@/server/profile";
import { rollTier } from "@/server/progression";

const URL_ME = "http://127.0.0.1:3000/api/me";
const DEVICE_ID = "3f2b8c1e-9d4a-4b7e-8a6f-1c2d3e4f5a6b";
const CATALOGUE = parseCatalogue(
  JSON.parse(readFileSync(new URL("../../../../fixtures/local-catalogue/demo.v1.json", import.meta.url), "utf8")),
);

let sharedDb: Db;

beforeAll(async () => {
  sharedDb = await createMemoryDb();
  await migrate(sharedDb);
}, 30_000);

beforeEach(async () => {
  await resetDb(sharedDb);
});

afterAll(async () => {
  await sharedDb?.close();
});

async function seedFind(
  db: Db,
  playerId: string,
  find: { clientId: string; h3: string; localId: string; takenAt: string },
  loot: { kind: "badge"; lootId: string; name: string }[],
): Promise<void> {
  const [row] = await db.query<{ id: string }>(
    "insert into finds (player_id, client_id, h3, local_id, taken_at) values ($1, $2, $3, $4, $5) returning id",
    [playerId, find.clientId, find.h3, find.localId, find.takenAt],
  );
  for (const item of loot) {
    await db.query("insert into loot (player_id, find_id, kind, loot_id, name) values ($1, $2, $3, $4, $5)", [
      playerId,
      row.id,
      item.kind,
      item.lootId,
      item.name,
    ]);
  }
}

describe("GET /api/me", () => {
  test("Given no X-Device-Id header, when GET /api/me is called, then it returns 401", async () => {
    const res = await route.GET(new Request(URL_ME));
    expect(res.status).toBe(401);
  });

  test("Given a player with 2 finds, then it returns a PlayerProfile listing both Locals and their loot, and the response validates against the contract", async () => {
    const db = sharedDb;
    const player = await getOrCreatePlayer(db, DEVICE_ID);

    await seedFind(
      db,
      player.id,
      {
        clientId: "6f1c2a3e-1b2c-4d5e-8f90-1234567890ab",
        h3: "89195da49b7ffff",
        localId: "traffic-cone",
        takenAt: "2026-11-28T10:00:00Z",
      },
      [{ kind: "badge", lootId: "street-furniture-badge", name: "Kerbkin Badge" }],
    );
    await seedFind(
      db,
      player.id,
      {
        clientId: "7a2d3b4f-2c3d-4e5f-9a01-234567890abc",
        h3: "89195da49a3ffff",
        localId: "rubber-duck",
        takenAt: "2026-11-28T11:00:00Z",
      },
      [{ kind: "badge", lootId: "oddity-badge", name: "Oddling Badge" }],
    );

    const res = await handleGetMe(new Request(URL_ME, { headers: { "X-Device-Id": DEVICE_ID } }), {
      db,
      catalogue: CATALOGUE,
    });
    expect(res.status).toBe(200);

    const body: unknown = await res.json();
    expect(PlayerProfile.safeParse(body).error).toBeUndefined();
    const profile = PlayerProfile.parse(body);

    expect(profile.locals.map((local) => local.localId).sort()).toEqual(["rubber-duck", "traffic-cone"]);
    const cone = profile.locals.find((local) => local.localId === "traffic-cone");
    expect(cone).toMatchObject({ name: "Conekin", family: "street-furniture" });
    const duck = profile.locals.find((local) => local.localId === "rubber-duck");
    expect(duck).toMatchObject({ name: "Quackle", family: "oddity" });

    expect(profile.loot.map((item) => `${item.kind}:${item.id}`).sort()).toEqual([
      "badge:oddity-badge",
      "badge:street-furniture-badge",
    ]);
  });
});

describe("Meet a Local again: a repeat find pops out and counts (#308)", () => {
  test("PlayerProfile.locals[] (MetLocal) gains timesMet, and GET /api/me returns it, counted from the player's finds of that Local", async () => {
    const db = sharedDb;
    const player = await getOrCreatePlayer(db, DEVICE_ID);
    const finds = [
      { clientId: "b1000000-0000-4000-8000-000000000001", h3: "89195da49b7ffff", localId: "traffic-cone" },
      { clientId: "b1000000-0000-4000-8000-000000000002", h3: "89195da49b7ffff", localId: "traffic-cone" },
      { clientId: "b1000000-0000-4000-8000-000000000003", h3: "89195da49a3ffff", localId: "traffic-cone" },
      { clientId: "b1000000-0000-4000-8000-000000000004", h3: "89195da49a3ffff", localId: "rubber-duck" },
    ];
    for (const [i, find] of finds.entries()) {
      await seedFind(db, player.id, { ...find, takenAt: `2026-11-28T1${i}:00:00Z` }, []);
    }
    const other = await getOrCreatePlayer(db, "4a3c9d2f-0e5b-4c8f-9b7a-2d3e4f5a6b7c");
    await seedFind(
      db,
      other.id,
      {
        clientId: "b1000000-0000-4000-8000-000000000005",
        h3: "89195da49b7ffff",
        localId: "traffic-cone",
        takenAt: "2026-11-28T15:00:00Z",
      },
      [],
    );

    const res = await handleGetMe(new Request(URL_ME, { headers: { "X-Device-Id": DEVICE_ID } }), {
      db,
      catalogue: CATALOGUE,
    });
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(PlayerProfile.safeParse(body).error).toBeUndefined();
    const profile = PlayerProfile.parse(body);

    expect(profile.locals.map((local) => local.localId).sort()).toEqual(["rubber-duck", "traffic-cone"]);
    expect(profile.locals.find((local) => local.localId === "traffic-cone")).toMatchObject({ timesMet: 3 });
    expect(profile.locals.find((local) => local.localId === "rubber-duck")).toMatchObject({ timesMet: 1 });
  });
});

/** Sheffield Cathedral's res-9 cell (design/map/DEMO-AREA.md); its centre is at about E 435400, N 387480. */
const CATHEDRAL_H3 = "8919420c973ffff";

async function profileWithCathedralFind(): Promise<{ db: Db; body: unknown }> {
  const db = sharedDb;
  const player = await getOrCreatePlayer(db, DEVICE_ID);
  await seedFind(
    db,
    player.id,
    {
      clientId: "8b3e4c5a-3d4e-4f60-8b12-34567890abcd",
      h3: CATHEDRAL_H3,
      localId: "traffic-cone",
      takenAt: "2026-11-28T10:00:00Z",
    },
    [],
  );
  const res = await handleGetMe(new Request(URL_ME, { headers: { "X-Device-Id": DEVICE_ID } }), {
    db,
    catalogue: CATALOGUE,
  });
  expect(res.status).toBe(200);
  return { db, body: await res.json() };
}

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => [key, ...keysOf(child)]);
  }
  return [];
}

describe("GET /api/me stamp grid reference (#114)", () => {
  test("Given a find in a known H3 cell, GET /api/me gives a stamp.gridRef in OS grid format for that cell's centre", async () => {
    const { body } = await profileWithCathedralFind();
    const profile = PlayerProfile.parse(body);
    const cone = profile.locals.find((local) => local.localId === "traffic-cone");
    expect(cone?.stamp.gridRef).toBe("SK 35 87");
  });

  test("No latitude or longitude goes into any response or table (P1)", async () => {
    const { db, body } = await profileWithCathedralFind();
    const coordinate = /^(lat|lng|lon|long|latitude|longitude)$/i;

    expect(keysOf(body).filter((key) => coordinate.test(key))).toEqual([]);
    const profile = PlayerProfile.parse(body);
    for (const local of profile.locals) {
      expect(local.stamp.gridRef).not.toMatch(/-?\d+\.\d+/);
    }

    const columns = await db.query<{ table_name: string; column_name: string }>(
      "select table_name, column_name from information_schema.columns where table_schema = 'public'",
    );
    expect(columns.filter((column) => coordinate.test(column.column_name))).toEqual([]);
  });
});

describe("Met Locals' stamps carry their place (#395)", () => {
  async function seedFindWithResult(
    playerId: string,
    find: { clientId: string; h3: string; localId: string; takenAt: string; place?: string },
  ): Promise<void> {
    const result = {
      status: "local",
      local: {
        localId: find.localId,
        stamp: {
          date: find.takenAt.slice(0, 10),
          gridRef: "SK 35 87",
          ...(find.place ? { place: find.place } : {}),
        },
      },
    };
    await sharedDb.query(
      "insert into finds (player_id, client_id, h3, local_id, taken_at, result) values ($1, $2, $3, $4, $5, $6)",
      [playerId, find.clientId, find.h3, find.localId, find.takenAt, JSON.stringify(result)],
    );
  }

  async function getProfile(): Promise<PlayerProfile> {
    const res = await handleGetMe(new Request(URL_ME, { headers: { "X-Device-Id": DEVICE_ID } }), {
      db: sharedDb,
      catalogue: CATALOGUE,
    });
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(PlayerProfile.safeParse(body).error).toBeUndefined();
    return PlayerProfile.parse(body);
  }

  test("GET /api/me sets stamp.place on each met Local's stamp from the stored find result of its first meeting, when that find was in a named place", async () => {
    const player = await getOrCreatePlayer(sharedDb, DEVICE_ID);
    await seedFindWithResult(player.id, {
      clientId: "c3950000-0000-4000-8000-000000000001",
      h3: CATHEDRAL_H3,
      localId: "traffic-cone",
      takenAt: "2026-11-28T10:00:00Z",
      place: "Sheffield Cathedral",
    });
    await seedFindWithResult(player.id, {
      clientId: "c3950000-0000-4000-8000-000000000002",
      h3: "89195da49b7ffff",
      localId: "traffic-cone",
      takenAt: "2026-11-28T11:00:00Z",
      place: "Peace Gardens",
    });

    const profile = await getProfile();
    const cone = profile.locals.find((local) => local.localId === "traffic-cone");
    expect(cone?.stamp.place).toBe("Sheffield Cathedral");
  });

  test("GET /api/me leaves stamp.place unset when the Local's first meeting was not in a named place", async () => {
    const player = await getOrCreatePlayer(sharedDb, DEVICE_ID);
    await seedFindWithResult(player.id, {
      clientId: "c3950000-0000-4000-8000-000000000003",
      h3: "89195da49a3ffff",
      localId: "rubber-duck",
      takenAt: "2026-11-28T10:00:00Z",
    });
    await seedFindWithResult(player.id, {
      clientId: "c3950000-0000-4000-8000-000000000004",
      h3: CATHEDRAL_H3,
      localId: "traffic-cone",
      takenAt: "2026-11-28T11:00:00Z",
      place: "Sheffield Cathedral",
    });

    const profile = await getProfile();
    const duck = profile.locals.find((local) => local.localId === "rubber-duck");
    expect(duck).toBeDefined();
    expect(duck?.stamp).not.toHaveProperty("place");
    expect(profile.locals.find((local) => local.localId === "traffic-cone")?.stamp.place).toBe("Sheffield Cathedral");
  });
});

const PROGRESSION = Progression.parse(
  JSON.parse(readFileSync(new URL("../../../../fixtures/progression/default.v1.json", import.meta.url), "utf8")),
);
const HEXES = HexInfoSample.parse(
  JSON.parse(readFileSync(new URL("../../../../fixtures/rarity/sample.v1.json", import.meta.url), "utf8")),
);
// The Diamond's hex, whose place facts give the recorded place lore, and Chapel Heights, which nobody has written about.
const DIAMOND = HEXES.find((hex) => hex.h3 === "8919420cbb7ffff")!;
const UNWRITTEN = HEXES.find((hex) => hex.h3 === "8919420cb03ffff")!;
const SECRET = "test-shared-secret";

/** A seed that rolls the cone a different tier in each hex, so only the first meeting's tier can match. */
function seedWithDifferentTiers(): number {
  for (let seed = 1; seed < 1000; seed++) {
    const tierIn = (rarity: number) =>
      rollTier({ progression: PROGRESSION, seed, rarity, category: "street-furniture", offline: false });
    if (tierIn(DIAMOND.rarity) !== tierIn(UNWRITTEN.rarity)) return seed;
  }
  throw new Error("no seed rolls different tiers in the two hexes");
}

describe("Met Locals carry their tier and place line (#245)", () => {
  let snapshotDir: string;

  beforeAll(() => {
    snapshotDir = mkdtempSync(path.join(tmpdir(), "me-tier-"));
  });

  afterAll(() => {
    rmSync(snapshotDir, { recursive: true, force: true });
  });

  async function interact(clientId: string, h3: string, takenAt: string, seed: number): Promise<FindResult> {
    const form = new FormData();
    form.set("clientId", clientId);
    form.set("h3", h3);
    form.set("takenAt", takenAt);
    form.set("simulated", "true");
    form.set("marker", "traffic-cone");
    form.set("snapshot", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }), "snapshot.jpg");
    const req = new Request("http://127.0.0.1:3000/api/finds", {
      method: "POST",
      headers: { "X-Device-Id": DEVICE_ID, "X-App-Secret": SECRET },
      body: form,
    });
    const res = await handlePostFind(req, {
      db: sharedDb,
      catalogue: CATALOGUE,
      env: {
        DEMO_MODE: "fixtures",
        __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:3000",
        APP_SHARED_SECRET: SECRET,
        SNAPSHOT_DIR: snapshotDir,
      },
      seed,
      now: () => new Date(takenAt),
    });
    expect(res.status).toBe(200);
    return FindResult.parse(await res.json());
  }

  test("GET /api/me returns each met Local's stored tier and placeLore (from the find that first met it)", async () => {
    const seed = seedWithDifferentTiers();
    const first = await interact("9c4f5d6b-4e5f-4a71-9c23-4567890abcde", DIAMOND.h3, "2026-11-28T10:00:00Z", seed);
    const later = await interact("ad5a6e7c-5f60-4b82-8d34-567890abcdef", UNWRITTEN.h3, "2026-11-28T11:00:00Z", seed);
    expect(first.status).toBe("local");
    expect(later.status).toBe("local");
    expect(later.local?.tier).not.toBe(first.local?.tier);
    expect(later.local?.placeLore).not.toBe(first.local?.placeLore);

    const res = await handleGetMe(new Request(URL_ME, { headers: { "X-Device-Id": DEVICE_ID } }), {
      db: sharedDb,
      catalogue: CATALOGUE,
    });
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(PlayerProfile.safeParse(body).error).toBeUndefined();
    const profile = PlayerProfile.parse(body);

    expect(profile.locals).toHaveLength(1);
    expect(profile.locals[0]).toMatchObject({
      localId: "traffic-cone",
      tier: first.local?.tier,
      placeLore: first.local?.placeLore,
    });
  });
});
