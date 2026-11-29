import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { PlayerProfile } from "../../../contracts/player-profile";
import { parseCatalogue } from "@/server/catalogue";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { MIGRATIONS_DIR } from "./migrations.mjs";
import { handleGetMe } from "@/server/profile";

const URL_ME = "http://127.0.0.1:3000/api/me";
const DEVICE_ID = "5d1e2f3a-4b5c-4d6e-8f70-8192a3b4c5d6";
const CATALOGUE = parseCatalogue(
  JSON.parse(readFileSync(new URL("../../../fixtures/local-catalogue/demo.v1.json", import.meta.url), "utf8")),
);
/** The last migration from before this issue: the schema a database with pre-economy item rows was built on. */
const LAST_PRE_ECONOMY_MIGRATION = 5;

let db: Db;
let legacyDir: string;
let playerId: string;
let findId: string;

/**
 * A database built and filled before the economy change (migrations 001–005, with a stored `item` row beside a
 * badge), then brought up to date by the real migrations.
 */
beforeAll(async () => {
  legacyDir = mkdtempSync(path.join(tmpdir(), "loot-legacy-"));
  for (const name of readdirSync(MIGRATIONS_DIR).filter((file) => /^\d+_.*\.sql$/.test(file))) {
    if (Number.parseInt(name, 10) <= LAST_PRE_ECONOMY_MIGRATION) {
      copyFileSync(path.join(MIGRATIONS_DIR, name), path.join(legacyDir, name));
    }
  }

  db = await createMemoryDb();
  await migrate(db, legacyDir);

  const player = await getOrCreatePlayer(db, DEVICE_ID);
  playerId = player.id;
  const [find] = await db.query<{ id: string }>(
    "insert into finds (player_id, client_id, h3, local_id, taken_at) values ($1, $2, $3, $4, $5) returning id",
    [playerId, "6e2f3a4b-5c6d-4e7f-8a90-a1b2c3d4e5f6", "89195da49b7ffff", "traffic-cone", "2026-11-28T10:00:00Z"],
  );
  findId = find.id;
  for (const [kind, lootId, name] of [
    ["badge", "street-furniture-badge", "Kerbkin Badge"],
    ["item", "hi-vis-sash", "Hi-Vis Sash"],
  ]) {
    await db.query("insert into loot (player_id, find_id, kind, loot_id, name) values ($1, $2, $3, $4, $5)", [
      playerId,
      findId,
      kind,
      lootId,
      name,
    ]);
  }

  await migrate(db);
}, 30_000);

afterAll(async () => {
  await db?.close();
  rmSync(legacyDir, { recursive: true, force: true });
});

describe("Stored item loot rows are gone (#247)", () => {
  test("A migration deletes item rows from loot (or constrains kind to badge)", async () => {
    const rows = await db.query<{ kind: string; loot_id: string }>("select kind, loot_id from loot order by loot_id");
    expect(rows.filter((row) => row.kind === "item")).toEqual([]);
    expect(rows).toEqual([{ kind: "badge", loot_id: "street-furniture-badge" }]);
  });

  test("GET /api/me still returns only badges", async () => {
    const res = await handleGetMe(new Request(URL_ME, { headers: { "X-Device-Id": DEVICE_ID } }), {
      db,
      catalogue: CATALOGUE,
    });
    expect(res.status).toBe(200);
    const profile = PlayerProfile.parse(await res.json());
    expect(profile.loot.map((loot) => `${loot.kind}:${loot.id}`)).toEqual(["badge:street-furniture-badge"]);
  });

  test("Inserting a loot row with kind 'item' fails (the loot.kind check allows only badge)", async () => {
    await expect(
      db.query("insert into loot (player_id, find_id, kind, loot_id, name) values ($1, $2, $3, $4, $5)", [
        playerId,
        findId,
        "item",
        "lost-button",
        "Lost Button",
      ]),
    ).rejects.toThrow(/check constraint/i);
    const items = await db.query<{ n: number }>("select count(*)::int as n from loot where kind = 'item'");
    expect(items).toEqual([{ n: 0 }]);
  });
});
