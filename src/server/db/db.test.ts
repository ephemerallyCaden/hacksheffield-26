import { afterEach, describe, expect, test } from "vitest";
import { createMemoryDb, getOrCreatePlayer, migrate, openDatabase, type Db } from "@/server/db";

const opened: Db[] = [];

async function migratedDb(): Promise<Db> {
  const db = await createMemoryDb();
  opened.push(db);
  await migrate(db);
  return db;
}

afterEach(async () => {
  await Promise.all(opened.splice(0).map((db) => db.close()));
});

async function columnsOf(db: Db, table: string): Promise<string[]> {
  const rows = await db.query<{ column_name: string }>(
    "select column_name from information_schema.columns where table_schema = 'public' and table_name = $1",
    [table],
  );
  return rows.map((row) => row.column_name);
}

describe("database schema v1", () => {
  test("Given a fresh database, when the migrations run, then tables exist for players (keyed by device id), finds (with h3 and a unique client_id) and loot", async () => {
    const db = await migratedDb();
    const tables = await db.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public'",
    );
    expect(tables.map((row) => row.table_name)).toEqual(expect.arrayContaining(["players", "finds", "loot"]));
    expect(await columnsOf(db, "players")).toContain("device_id");
    expect(await columnsOf(db, "finds")).toEqual(expect.arrayContaining(["h3", "client_id"]));
    expect((await columnsOf(db, "loot")).length).toBeGreaterThan(0);
  });

  test("Inserting a second find with the same client_id fails, and getOrCreatePlayer(deviceId) returns the same player for the same device id", async () => {
    const db = await migratedDb();
    const first = await getOrCreatePlayer(db, "device-a");
    const again = await getOrCreatePlayer(db, "device-a");
    const other = await getOrCreatePlayer(db, "device-b");
    expect(again).toEqual(first);
    expect(first.deviceId).toBe("device-a");
    expect(other.id).not.toBe(first.id);

    const insert = "insert into finds (player_id, client_id, h3) values ($1, $2, $3)";
    const clientId = "6f1c2a3e-1b2c-4d5e-8f90-1234567890ab";
    await db.query(insert, [first.id, clientId, "89195da49b7ffff"]);
    await expect(db.query(insert, [other.id, clientId, "89195da49a3ffff"])).rejects.toMatchObject({ code: "23505" });
  });

  test("No table has a latitude or longitude column", async () => {
    const db = await migratedDb();
    const rows = await db.query<{ table_name: string; column_name: string }>(
      "select table_name, column_name from information_schema.columns where table_schema = 'public'",
    );
    expect(rows.length).toBeGreaterThan(0);
    const locationColumns = rows.filter((row) =>
      /(^|_)(lat|lng|lon|long|latitude|longitude)(_|$)/i.test(row.column_name),
    );
    expect(locationColumns).toEqual([]);
  });

  test("Given DATABASE_URL is unset and DEMO_MODE=fixtures, the server uses an in-memory PGlite with the migrations applied, and logs 'using in-memory database'", async () => {
    const logs: string[] = [];
    const db = await openDatabase({ env: { DEMO_MODE: "fixtures" }, log: (message) => logs.push(message) });
    opened.push(db);
    expect(logs.some((line) => line.includes("using in-memory database"))).toBe(true);
    const player = await getOrCreatePlayer(db, "demo-device");
    expect(player.deviceId).toBe("demo-device");
  });
});
