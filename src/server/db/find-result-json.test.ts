import { copyFileSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { MIGRATIONS_DIR } from "./migrations.mjs";

/** The last migration from before #391: the schema the string-encoded results were written on. */
const LAST_PRE_391_MIGRATION = 6;
const DEVICE_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const STRING_CLIENT_ID = "8b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e";
const OBJECT_CLIENT_ID = "9c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f";
const STORED = { status: "local", local: { localId: "traffic-cone", name: "Conekin", loot: [] } };

let db: Db;
let legacyDir: string;

/** A database built on the migrations before #391, holding one string-encoded and one object result, then migrated. */
beforeAll(async () => {
  legacyDir = mkdtempSync(path.join(tmpdir(), "find-result-legacy-"));
  for (const name of readdirSync(MIGRATIONS_DIR).filter((file) => /^\d+_.*\.sql$/.test(file))) {
    if (Number.parseInt(name, 10) <= LAST_PRE_391_MIGRATION) {
      copyFileSync(path.join(MIGRATIONS_DIR, name), path.join(legacyDir, name));
    }
  }

  db = await createMemoryDb();
  await migrate(db, legacyDir);

  const player = await getOrCreatePlayer(db, DEVICE_ID);
  const insert = `insert into finds (player_id, client_id, h3, local_id, result)
                  values ($1, $2, '89195da49b7ffff', 'traffic-cone', $3)`;
  await db.query(insert.replace("$3", "to_jsonb($3::text)"), [player.id, STRING_CLIENT_ID, JSON.stringify(STORED)]);
  await db.query(insert.replace("$3", "$3::text::jsonb"), [player.id, OBJECT_CLIENT_ID, JSON.stringify(STORED)]);
  const [before] = await db.query<{ type: string }>("select jsonb_typeof(result) as type from finds where client_id = $1", [
    STRING_CLIENT_ID,
  ]);
  expect(before?.type).toBe("string");

  await migrate(db);
}, 30_000);

afterAll(async () => {
  await db?.close();
  rmSync(legacyDir, { recursive: true, force: true });
});

describe("A find's stored result is real JSON in Postgres (#391)", () => {
  test("A migration converts existing string-encoded rows to objects (UPDATE finds SET result = (result #>> '{}')::jsonb WHERE jsonb_typeof(result) = 'string'), tested", async () => {
    const rows = await db.query<{ client_id: string; type: string; result: unknown }>(
      "select client_id, jsonb_typeof(result) as type, result from finds order by client_id",
    );
    expect(rows).toEqual([
      { client_id: STRING_CLIENT_ID, type: "object", result: STORED },
      { client_id: OBJECT_CLIENT_ID, type: "object", result: STORED },
    ]);
  });
});
