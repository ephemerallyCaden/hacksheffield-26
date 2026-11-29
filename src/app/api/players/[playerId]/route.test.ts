import { readFileSync } from "node:fs";
import path from "node:path";
import { cellToChildren, cellToParent, getResolution, isValidCell } from "h3-js";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { District } from "../../../../../contracts/district";
import { Leaderboard } from "../../../../../contracts/leaderboard";
import type { LocalCatalogue } from "../../../../../contracts/local-catalogue";
import { PublicProfile } from "../../../../../contracts/public-profile";
import * as players from "@/app/api/players/[playerId]/route";
import { loadCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handleGetLeaderboard, handleGetPublicProfile } from "@/server/leaderboard";
import { loadShops } from "@/server/shop";

const SECRET = "test-shared-secret";
const CALLER = "3f2b8c1e-9d4a-4b7e-8a6f-1c2d3e4f5a6b";
const AUTH = { "X-Device-Id": CALLER, "X-App-Secret": SECRET };
/** The finder's own device: it must never appear in what other players see. */
const FINDER = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
/** Weston Park and the Diamond (a named district), and an unnamed res-7 area beside it. */
const DISTRICT = "8719420cbffffff";
const OTHER_AREA = "8719420c8ffffff";
const FIXTURES = path.join(process.cwd(), "fixtures");
const FIXTURE_BOARD = Leaderboard.parse(
  JSON.parse(readFileSync(path.join(FIXTURES, "leaderboard/demo.v1.json"), "utf8")),
);

let db: Db;
let catalogue: LocalCatalogue;
let districts: readonly District[];
let sequence = 0;

function uuid(): string {
  sequence += 1;
  return `00000000-0000-4000-8000-${sequence.toString(16).padStart(12, "0")}`;
}

function profileUrl(playerId: string): string {
  return `http://127.0.0.1:3000/api/players/${encodeURIComponent(playerId)}`;
}

function get(url: string): Request {
  return new Request(url, { headers: AUTH });
}

type SeedFind = { h3: string; localId: string; tier: string; xp: number; takenAt: string; badge?: { id: string; name: string } };

async function addFinds(playerId: string, finds: SeedFind[]): Promise<void> {
  for (const find of finds) {
    const [row] = await db.query<{ id: string }>(
      "insert into finds (player_id, client_id, h3, local_id, tier, xp, taken_at) values ($1, $2, $3, $4, $5, $6, $7) returning id",
      [playerId, uuid(), find.h3, find.localId, find.tier, find.xp, find.takenAt],
    );
    if (!find.badge) continue;
    await db.query(
      "insert into loot (player_id, find_id, kind, loot_id, name, tier, created_at) values ($1, $2, 'badge', $3, $4, 'common', $5)",
      [playerId, row!.id, find.badge.id, find.badge.name, find.takenAt],
    );
  }
}

/** Every key and every string value anywhere in `value`. */
function keysAndStrings(value: unknown, keys: string[] = [], strings: string[] = []): { keys: string[]; strings: string[] } {
  if (typeof value === "string") strings.push(value);
  else if (Array.isArray(value)) for (const item of value) keysAndStrings(item, keys, strings);
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      keys.push(key);
      keysAndStrings(item, keys, strings);
    }
  }
  return { keys, strings };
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

describe("GET /api/players/:playerId (#370)", () => {
  test("GET /api/players/:playerId returns a PublicProfile: level, title, XP, local status, the Locals met with tier and times met, badges, and res-7 areas with counts; 404 for an unknown player", async () => {
    const player = await getOrCreatePlayer(db, FINDER);
    const [inDistrict, alsoInDistrict] = cellToChildren(DISTRICT, 9);
    const [elsewhere] = cellToChildren(OTHER_AREA, 9);
    await addFinds(player.id, [
      { h3: inDistrict!, localId: "traffic-cone", tier: "uncommon", xp: 75, takenAt: "2026-11-27T10:00:00Z", badge: { id: "street-furniture-badge", name: "Kerbkin Badge" } },
      { h3: elsewhere!, localId: "potted-plant", tier: "rare", xp: 180, takenAt: "2026-11-27T11:00:00Z", badge: { id: "flower-plant-badge", name: "Sprigling Badge" } },
      { h3: alsoInDistrict!, localId: "traffic-cone", tier: "common", xp: 13, takenAt: "2026-11-28T09:00:00Z" },
    ]);

    const res = await handleGetPublicProfile(get(profileUrl(player.id)), player.id, { db, catalogue, districts });
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(PublicProfile.safeParse(body).error).toBeUndefined();
    const profile = PublicProfile.parse(body);

    expect(profile).toMatchObject({ playerId: player.id, xp: 268, level: 3, title: "Engineer-Naturalist", localStatus: "Newcomer" });
    expect(profile.localsMet).toEqual([
      { speciesId: "traffic-cone", name: "Conekin", tier: "uncommon", timesMet: 2 },
      { speciesId: "potted-plant", name: "Pottle", tier: "rare", timesMet: 1 },
    ]);
    expect(profile.badges).toEqual([
      { id: "street-furniture-badge", name: "Kerbkin Badge" },
      { id: "flower-plant-badge", name: "Sprigling Badge" },
    ]);
    expect(profile.areas).toEqual([
      { h3: DISTRICT, name: "Weston Park and the Diamond", finds: 2 },
      { h3: OTHER_AREA, finds: 1 },
    ]);

    const unknown = "11111111-2222-4333-8444-555555555555";
    expect((await handleGetPublicProfile(get(profileUrl(unknown)), unknown, { db, catalogue, districts })).status).toBe(404);
    expect((await handleGetPublicProfile(get(profileUrl("nobody")), "nobody", { db, catalogue, districts })).status).toBe(404);
  });

  test("P1: a player's areas are only the res-7 parents of their finds' hexes, with counts; no res-9 hex, revealed-hex trail, lat/lng or device id appears in the leaderboard or the profile", async () => {
    const player = await getOrCreatePlayer(db, FINDER);
    const hexes = [...cellToChildren(DISTRICT, 9).slice(10, 12), cellToChildren(OTHER_AREA, 9)[20]!];
    await addFinds(
      player.id,
      hexes.map((h3, i) => ({ h3, localId: "rubber-duck", tier: "common", xp: 10, takenAt: `2026-11-2${i}T10:00:00Z` })),
    );

    const board = await (
      await handleGetLeaderboard(get("http://127.0.0.1:3000/api/leaderboard?limit=50"), { db, catalogue, districts })
    ).json();
    const profile = await (
      await handleGetPublicProfile(get(profileUrl(player.id)), player.id, { db, catalogue, districts })
    ).json();

    expect(PublicProfile.parse(profile).areas.map(({ h3, finds }) => ({ h3, finds }))).toEqual([
      { h3: cellToParent(hexes[0]!, 7), finds: 2 },
      { h3: cellToParent(hexes[2]!, 7), finds: 1 },
    ]);
    for (const [name, body] of Object.entries({ leaderboard: board, profile })) {
      const { keys, strings } = keysAndStrings(body);
      expect(strings, `${name}: the finder's device id`).not.toContain(FINDER);
      expect(
        strings.filter((text) => isValidCell(text) && getResolution(text) !== 7),
        `${name}: H3 cells finer or coarser than res 7`,
      ).toEqual([]);
      expect(
        keys.filter((key) => /^(lat|lng|lon|latitude|longitude|trail|revealed|hexes|deviceId|device_id)$/i.test(key)),
        `${name}: position, trail or device fields`,
      ).toEqual([]);
      for (const hex of hexes) expect(JSON.stringify(body), `${name}: the find hex ${hex}`).not.toContain(hex);
    }
  });

  test("Under DEMO_MODE=fixtures with no database, GET /api/players/:playerId serves fixtures/public-profile/<playerId>.v1.json for each leaderboard fixture player, logged (C2), and 404 for anyone else", async () => {
    const info = vi.spyOn(console, "info");
    try {
      for (const entry of FIXTURE_BOARD.entries) {
        const res = await players.GET(get(profileUrl(entry.playerId)), { params: Promise.resolve({ playerId: entry.playerId }) });
        expect(res.status, entry.displayName).toBe(200);
        const file = `fixtures/public-profile/${entry.playerId}.v1.json`;
        const fixture = JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"));
        const profile = PublicProfile.parse(await res.json());
        expect(profile).toEqual(fixture);
        expect(profile, "the profile agrees with its leaderboard row").toMatchObject({
          displayName: entry.displayName,
          level: entry.level,
          title: entry.title,
          xp: entry.xp,
          localStatus: entry.localStatus,
        });
        expect(profile.localsMet.length).toBe(entry.localsMet);
        expect(profile.areas.length).toBe(entry.areasExplored);
        expect(info.mock.calls.flat().join("\n")).toContain(file);
      }

      for (const playerId of ["11111111-2222-4333-8444-555555555555", "../leaderboard/demo"]) {
        const res = await players.GET(get(profileUrl(playerId)), { params: Promise.resolve({ playerId }) });
        expect(res.status, playerId).toBe(404);
      }
    } finally {
      info.mockRestore();
    }
  });
});
