import { readFileSync } from "node:fs";
import path from "node:path";
import { cellToCenterChild, gridDisk } from "h3-js";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { District } from "../../../../contracts/district";
import { Leaderboard } from "../../../../contracts/leaderboard";
import type { LocalCatalogue } from "../../../../contracts/local-catalogue";
import { Progression } from "../../../../contracts/progression";
import * as leaderboard from "@/app/api/leaderboard/route";
import * as players from "@/app/api/players/[playerId]/route";
import { loadCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handleGetLeaderboard } from "@/server/leaderboard";
import { loadShops } from "@/server/shop";

const URL_LEADERBOARD = "http://127.0.0.1:3000/api/leaderboard";
const SECRET = "test-shared-secret";
const CALLER = "3f2b8c1e-9d4a-4b7e-8a6f-1c2d3e4f5a6b";
const AUTH = { "X-Device-Id": CALLER, "X-App-Secret": SECRET };
/** A res-7 area in central Sheffield (Weston Park and the Diamond), and the areas around it. */
const AREAS = gridDisk("8719420cbffffff", 2).sort();
const FIXTURE = Leaderboard.parse(
  JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/leaderboard/demo.v1.json"), "utf8")),
);

let db: Db;
let catalogue: LocalCatalogue;
let districts: readonly District[];
let sequence = 0;

function uuid(): string {
  sequence += 1;
  return `00000000-0000-4000-8000-${sequence.toString(16).padStart(12, "0")}`;
}

/** A player who joined at `createdAt` and met `traffic-cone` once in each of `areas`, each find earning `xp`. */
async function addPlayer(createdAt: string, finds: { area: string; xp: number }[]): Promise<string> {
  const player = await getOrCreatePlayer(db, uuid());
  await db.query("update players set created_at = $2 where id = $1", [player.id, createdAt]);
  for (const find of finds) {
    await db.query(
      "insert into finds (player_id, client_id, h3, local_id, tier, xp, taken_at) values ($1, $2, $3, 'traffic-cone', 'common', $4, $5)",
      [player.id, uuid(), cellToCenterChild(find.area, 9), find.xp, "2026-11-28T10:00:00Z"],
    );
  }
  return player.id;
}

function get(url: string, headers: Record<string, string> = AUTH): Request {
  return new Request(url, { headers });
}

beforeAll(async () => {
  vi.stubEnv("DEMO_MODE", "fixtures");
  vi.stubEnv("__NEXT_PRIVATE_ORIGIN", "http://127.0.0.1:3000");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("APP_SHARED_SECRET", SECRET);
  db = await createMemoryDb();
  await migrate(db);
  catalogue = await loadCatalogue();
  districts = (await loadShops()).districts;
}, 30_000);

beforeEach(async () => {
  await resetDb(db);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await db?.close();
});

describe("GET /api/leaderboard (#370)", () => {
  test("GET /api/leaderboard?limit=50 returns players ranked by XP (ties by earliest), as a Leaderboard", async () => {
    const top = await addPlayer("2026-11-05T09:00:00Z", [
      { area: AREAS[0]!, xp: 300 },
      { area: AREAS[0]!, xp: 220 },
    ]);
    const late = await addPlayer("2026-11-03T09:00:00Z", [{ area: AREAS[1]!, xp: 300 }]);
    const early = await addPlayer("2026-11-01T09:00:00Z", [{ area: AREAS[2]!, xp: 300 }]);
    const fresh = await addPlayer("2026-11-02T09:00:00Z", []);

    const res = await handleGetLeaderboard(get(`${URL_LEADERBOARD}?limit=50`), { db, catalogue, districts });
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(Leaderboard.safeParse(body).error).toBeUndefined();
    const { entries } = Leaderboard.parse(body);

    expect(entries.map((entry) => entry.playerId)).toEqual([top, early, late, fresh]);
    expect(entries.map((entry) => entry.xp)).toEqual([520, 300, 300, 0]);
    expect(entries.map((entry) => entry.level), "levels from Progression.levelThresholds").toEqual([5, 4, 4, 1]);
    expect(entries[0]).toMatchObject({ title: "Engineer", localsMet: 1, areasExplored: 1 });
    expect(entries[3]).toMatchObject({ localsMet: 0, areasExplored: 0, localStatus: "Newcomer" });

    const limited = await handleGetLeaderboard(get(`${URL_LEADERBOARD}?limit=2`), { db, catalogue, districts });
    expect(Leaderboard.parse(await limited.json()).entries.map((entry) => entry.playerId)).toEqual([top, early]);
  });

  test('localStatus comes from Progression.localStatus: under 5 res-7 areas is "Newcomer", from 5 "Sheffield Local", from 12 "Sheffield Legend"', async () => {
    const progression = Progression.parse(
      JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/progression/default.v1.json"), "utf8")),
    );
    expect(progression.localStatus).toEqual([
      { minAreas: 0, label: "Newcomer" },
      { minAreas: 5, label: "Sheffield Local" },
      { minAreas: 12, label: "Sheffield Legend" },
    ]);

    const byAreas = new Map<string, number>();
    for (const [i, count] of [4, 5, 11, 12].entries()) {
      const id = await addPlayer(`2026-11-0${i + 1}T09:00:00Z`, AREAS.slice(0, count).map((area) => ({ area, xp: 10 })));
      byAreas.set(id, count);
    }

    const res = await handleGetLeaderboard(get(`${URL_LEADERBOARD}?limit=50`), { db, catalogue, districts });
    const { entries } = Leaderboard.parse(await res.json());
    const statuses = entries.map((entry) => [byAreas.get(entry.playerId), entry.areasExplored, entry.localStatus]);
    expect(statuses.sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([
      [4, 4, "Newcomer"],
      [5, 5, "Sheffield Local"],
      [11, 11, "Sheffield Local"],
      [12, 12, "Sheffield Legend"],
    ]);
  });

  test("GET /api/leaderboard and GET /api/players/:playerId use the same auth headers as the other routes: 401 without X-Device-Id or X-App-Secret", async () => {
    const playerId = FIXTURE.entries[0]!.playerId;
    const profileUrl = `http://127.0.0.1:3000/api/players/${playerId}`;
    const profile = (headers: Record<string, string>) =>
      players.GET(get(profileUrl, headers), { params: Promise.resolve({ playerId }) });

    expect((await leaderboard.GET(get(URL_LEADERBOARD, {}))).status, "no headers").toBe(401);
    expect((await leaderboard.GET(get(URL_LEADERBOARD, { "X-Device-Id": CALLER }))).status, "no secret").toBe(401);
    expect(
      (await leaderboard.GET(get(URL_LEADERBOARD, { "X-Device-Id": CALLER, "X-App-Secret": "wrong" }))).status,
      "a wrong secret",
    ).toBe(401);
    expect((await leaderboard.GET(get(URL_LEADERBOARD))).status, "both headers").toBe(200);

    expect((await profile({})).status, "no headers").toBe(401);
    expect((await profile({ "X-Device-Id": CALLER })).status, "no secret").toBe(401);
    expect((await profile(AUTH)).status, "both headers").toBe(200);
  });

  test("Under DEMO_MODE=fixtures with no database, GET /api/leaderboard serves fixtures/leaderboard/demo.v1.json, logged (C2)", async () => {
    const info = vi.spyOn(console, "info");
    try {
      const res = await leaderboard.GET(get(`${URL_LEADERBOARD}?limit=50`));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(FIXTURE);
      expect(info.mock.calls.flat().join("\n")).toContain("fixtures/leaderboard/demo.v1.json");

      const top3 = await leaderboard.GET(get(`${URL_LEADERBOARD}?limit=3`));
      expect(Leaderboard.parse(await top3.json()).entries).toEqual(FIXTURE.entries.slice(0, 3));
    } finally {
      info.mockRestore();
    }
  });
});
