import { readFileSync } from "node:fs";
import path from "node:path";
import { cellToLatLng, cellToParent, getResolution, greatCircleDistance } from "h3-js";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { District } from "../../contracts/district";
import { Leaderboard } from "../../contracts/leaderboard";
import type { LocalCatalogue } from "../../contracts/local-catalogue";
import { Progression } from "../../contracts/progression";
import { PublicProfile } from "../../contracts/public-profile";
import type { Tier } from "../../contracts/tier";
import { loadCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { handleGetLeaderboard, handleGetPublicProfile } from "@/server/leaderboard";
import { LONDON, PLACES } from "@/server/places.mjs";
import { loadShops } from "@/server/shop";
import { xpFor } from "@/server/xp";
import { ABROAD, UK_CITIES } from "./clusters.mjs";
import { removeDemo, seedDemo } from "./seed-demo.mjs";

const SHEFFIELD_CENTRE: [number, number] = [53.3811, -1.4701];
const REAL_DEVICE = "3f2b8c1e-9d4a-4b7e-8a6f-1c2d3e4f5a6b";
const PROGRESSION = Progression.parse(
  JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/progression/default.v1.json"), "utf8")),
);

let db: Db;
let catalogue: LocalCatalogue;
let districts: readonly District[];

async function counts(): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  for (const table of ["players", "finds", "loot"]) {
    const [row] = await db.query<{ count: number }>(`select count(*)::int as count from ${table}`);
    result[table] = row!.count;
  }
  return result;
}

async function board() {
  const res = await handleGetLeaderboard(new Request("http://127.0.0.1:3000/api/leaderboard?limit=50"), { db, catalogue, districts });
  return Leaderboard.parse(await res.json()).entries;
}

/** A real player with one find and its badge, which the seed must never touch. */
async function addRealPlayer(): Promise<string> {
  const player = await getOrCreatePlayer(db, REAL_DEVICE);
  const [find] = await db.query<{ id: string }>(
    "insert into finds (player_id, client_id, h3, local_id, tier, xp) values ($1, $2, '8919420cbb7ffff', 'traffic-cone', 'common', 30) returning id",
    [player.id, "0f0e0d0c-0b0a-4909-8807-060504030201"],
  );
  await db.query("insert into loot (player_id, find_id, kind, loot_id, name) values ($1, $2, 'badge', 'street-furniture-badge', 'Kerbkin Badge')", [
    player.id,
    find!.id,
  ]);
  return player.id;
}

beforeAll(async () => {
  db = await createMemoryDb();
  await migrate(db);
  catalogue = await loadCatalogue();
  districts = (await loadShops()).districts;
}, 30_000);

beforeEach(async () => {
  await resetDb(db);
});

afterAll(async () => {
  await db?.close();
});

/** The places the clusters gather round: #451's cities, and #494's neighbourhoods and mainland Europe. */
const CLUSTER_CENTRES = PLACES.map(([, lat, lng]) => [lat, lng] as [number, number]);

describe("npm run db:seed-demo (#370)", () => {
  test("npm run db:seed-demo adds about 30 demo players: Sheffield-flavoured names, levels 1–10 with the top few near 10, XP by the Progression rules, finds over real res-7 areas around Sheffield, and a mix of Locals and tiers", async () => {
    const scripts = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")).scripts as Record<string, string>;
    expect(scripts["db:seed-demo"], "the npm script").toContain("tools/db/seed-demo.mjs");

    const realId = await addRealPlayer();
    await seedDemo(db);

    const demo = (await board()).filter((entry) => entry.playerId !== realId);
    expect(demo.length).toBeGreaterThanOrEqual(25);
    expect(demo.length).toBeLessThanOrEqual(35);
    expect(new Set(demo.map((entry) => entry.displayName)).size, "distinct display names").toBe(demo.length);

    const levels = demo.map((entry) => entry.level);
    expect(Math.min(...levels)).toBe(1);
    expect(Math.max(...levels)).toBe(10);
    expect(levels.filter((level) => level >= 9).length, "the top few are near level 10").toBeGreaterThanOrEqual(3);
    expect(new Set(demo.map((entry) => entry.localStatus))).toEqual(new Set(["Newcomer", "Sheffield Local", "Sheffield Legend"]));
    expect(new Set(demo.map((entry) => entry.title)).size, "a mix of titles").toBeGreaterThanOrEqual(5);

    const finds = await db.query<{ player_id: string; h3: string; local_id: string; tier: Tier; xp: number }>(
      "select player_id, h3, local_id, tier, xp from finds where player_id <> $1 order by player_id, taken_at, created_at",
      [realId],
    );
    const ids = new Set(catalogue.map((entry) => entry.id));
    expect(finds.filter((find) => !ids.has(find.local_id)), "Locals from the catalogue").toEqual([]);
    expect(new Set(finds.map((find) => find.local_id)).size, "a mix of Locals").toBeGreaterThanOrEqual(20);
    expect(new Set(finds.map((find) => find.tier))).toEqual(new Set(["common", "uncommon", "rare", "legendary"]));
    for (const find of finds) {
      expect(getResolution(find.h3), "a find stores its res-9 hex").toBe(9);
      const area = cellToLatLng(cellToParent(find.h3, 7));
      const km = Math.min(...[SHEFFIELD_CENTRE, ...CLUSTER_CENTRES].map((centre) => greatCircleDistance(area, centre, "km")));
      expect(km, `${find.h3}'s area is around Sheffield or a cluster city (#451)`).toBeLessThanOrEqual(15);
    }
    expect(new Set(finds.map((find) => cellToParent(find.h3, 7))).size, "spread over areas").toBeGreaterThanOrEqual(12);

    const familyOf = new Map(catalogue.map((entry) => [entry.id, entry.family]));
    const byPlayer = Map.groupBy(finds, (find) => find.player_id);
    for (const [playerId, history] of byPlayer) {
      const expected = history.map((find, i) => {
        const before = history.slice(0, i);
        return xpFor({
          progression: PROGRESSION,
          tier: find.tier,
          isNewFamily: !before.some((earlier) => familyOf.get(earlier.local_id) === familyOf.get(find.local_id)),
          isNewArea: !before.some((earlier) => cellToParent(earlier.h3, 7) === cellToParent(find.h3, 7)),
          repeatsOfSpecies: before.filter((earlier) => earlier.local_id === find.local_id).length,
        });
      });
      expect(history.map((find) => find.xp), `${playerId}: each find's XP by the Progression rules`).toEqual(expected);
    }
  });

  test("Seeding is idempotent: running npm run db:seed-demo again leaves the same players, finds and badges", async () => {
    await addRealPlayer();
    await seedDemo(db);
    const once = { counts: await counts(), board: await board() };
    await seedDemo(db);
    expect({ counts: await counts(), board: await board() }).toEqual(once);
  });

  test("Every seeded row is marked as demo: npm run db:seed-demo -- --remove deletes exactly those rows (tested on PGlite)", async () => {
    const realId = await addRealPlayer();
    const before = { counts: await counts(), board: await board() };
    await seedDemo(db);
    expect((await counts()).players).toBeGreaterThan(before.counts.players);

    await removeDemo(db);
    expect({ counts: await counts(), board: await board() }).toEqual(before);
    expect(before.board.map((entry) => entry.playerId)).toEqual([realId]);
  });
});

/** #451's cities, and each place's region of the UK (or "Abroad"). */
const CITIES_451 = new Set([...UK_CITIES, ...ABROAD].map(([name]) => name));
const REGION = new Map(PLACES.map(([name, , , region]) => [name, region]));
const SPAIN = ["Madrid", "Barcelona"];
const GERMANY = ["Berlin", "Munich"];

async function profileOf(playerId: string) {
  const res = await handleGetPublicProfile(new Request(`http://127.0.0.1:3000/api/players/${playerId}`), playerId, { db, catalogue, districts });
  return PublicProfile.parse(await res.json());
}

describe("the leaderboard's top players have been further (#494)", () => {
  test("The top 5 demo players by XP each have 10–14 clusters, named in their public profiles: at least 5 UK regions, several London neighbourhoods, and 2–3 abroad with one in Spain and one in Germany; the other demo players keep #451's", async () => {
    await seedDemo(db);
    for (const [rank, entry] of (await board()).entries()) {
      const { areas } = await profileOf(entry.playerId);
      const places = areas.flatMap(({ h3, name }) =>
        name && greatCircleDistance(cellToLatLng(h3), SHEFFIELD_CENTRE, "km") > 15 ? [name] : [],
      );
      const who = `${rank + 1}. ${entry.displayName}`;
      expect(places.filter((name) => !REGION.has(name)), `${who}: only places' names`).toEqual([]);
      expect(new Set(places).size, `${who}: each place named once`).toBe(places.length);
      if (rank >= 5) {
        expect(places.filter((name) => !CITIES_451.has(name)), `${who} keeps #451's cities`).toEqual([]);
        const most = entry.level >= 8 ? 6 : entry.level >= 5 ? 4 : entry.level >= 3 ? 2 : 1;
        expect(places.length, `${who} keeps #451's clusters`).toBeLessThanOrEqual(most);
        continue;
      }
      expect(places.length, `${who}'s clusters`).toBeGreaterThanOrEqual(10);
      expect(places.length, `${who}'s clusters`).toBeLessThanOrEqual(14);
      const uk = new Set(places.map((name) => REGION.get(name)).filter((region) => region !== "Abroad"));
      expect(uk.size, `${who}'s UK regions`).toBeGreaterThanOrEqual(5);
      expect(places.filter((name) => LONDON.some(([place]) => place === name)).length, `${who}'s London neighbourhoods`).toBeGreaterThanOrEqual(2);
      const abroad = places.filter((name) => REGION.get(name) === "Abroad");
      expect(abroad.length, `${who} abroad`).toBeGreaterThanOrEqual(2);
      expect(abroad.length, `${who} abroad`).toBeLessThanOrEqual(3);
      expect(abroad.filter((name) => SPAIN.includes(name)), `${who} in Spain`).not.toEqual([]);
      expect(abroad.filter((name) => GERMANY.includes(name)), `${who} in Germany`).not.toEqual([]);
    }
  });
});
