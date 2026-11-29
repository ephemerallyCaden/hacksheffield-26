import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";

/** Calls that boot or migrate a PGlite database. */
const BOOT_CALLS = new Set(["createMemoryDb", "migrate", "openDatabase", "serverDb"]);

/**
 * Every test file under src/ that boots a database (#180), found rather than listed, so a new file copying a
 * per-test boot fails here instead of timing out at random under gate load.
 */
const THIS_FILE = "src/server/db/pglite-boot.test.ts";
const PGLITE_TEST_FILES = readdirSync("src", { recursive: true, encoding: "utf8" })
  .map((file) => path.posix.join("src", file.split(path.sep).join("/")))
  .filter((file) => file.endsWith(".test.ts") && file !== THIS_FILE)
  .filter((file) => [...BOOT_CALLS].some((name) => readFileSync(file, "utf8").includes(`${name}(`)))
  .sort();

function calleeName(call: ts.CallExpression): string | undefined {
  const callee = call.expression;
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
  return undefined;
}

function enclosingHook(node: ts.Node): ts.CallExpression | undefined {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isCallExpression(parent) && calleeName(parent) === "beforeAll") return parent;
  }
  return undefined;
}

interface BootReport {
  /** `beforeAll` hooks that boot the database, and whether each states its own timeout. */
  bootHooks: { hasTimeout: boolean }[];
  /** Boot calls outside any `beforeAll` hook, as `name@line`. */
  strayBootCalls: string[];
}

function bootReport(file: string): BootReport {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const hooks = new Map<ts.CallExpression, { hasTimeout: boolean }>();
  const strayBootCalls: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const name = calleeName(node);
      if (name && BOOT_CALLS.has(name)) {
        const hook = enclosingHook(node);
        if (hook) hooks.set(hook, { hasTimeout: hook.arguments.length >= 2 });
        else strayBootCalls.push(`${name}@${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { bootHooks: [...hooks.values()], strayBootCalls };
}

describe("PGlite boot in database-backed tests (#140)", () => {
  test("finds-tier.test.ts (and finds-xp.test.ts, the same pattern) boots and migrates PGlite once in a beforeAll that gives its own timeout (#180)", () => {
    expect(PGLITE_TEST_FILES).toEqual(expect.arrayContaining(["src/server/finds-tier.test.ts", "src/server/finds-xp.test.ts"]));
    for (const file of ["src/server/finds-tier.test.ts", "src/server/finds-xp.test.ts"]) {
      expect({ file, ...bootReport(file) }).toEqual({ file, bootHooks: [{ hasTimeout: true }], strayBootCalls: [] });
    }
  });

  test("In each PGlite-backed test file, starting and migrating the in-memory database happens once per file, in a beforeAll hook with its own stated timeout, so no individual test spends its 5 s default waiting for PGlite to boot", () => {
    const reports = Object.fromEntries(PGLITE_TEST_FILES.map((file) => [file, bootReport(file)]));
    for (const file of PGLITE_TEST_FILES) {
      expect({ file, strayBootCalls: reports[file].strayBootCalls }).toEqual({ file, strayBootCalls: [] });
      expect({ file, bootHooks: reports[file].bootHooks.length }).toEqual({ file, bootHooks: 1 });
      expect({ file, bootHooks: reports[file].bootHooks }).toEqual({ file, bootHooks: [{ hasTimeout: true }] });
    }
  });
});

describe("resetDb (#140)", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createMemoryDb();
    await migrate(db);
  }, 30_000);

  afterAll(async () => {
    await db.close();
  });

  test("Each test still gets a clean database state (no test depends on another's rows): resetDb empties every table but keeps the migrated schema", async () => {
    const player = await getOrCreatePlayer(db, "device-a");
    const [find] = await db.query<{ id: string }>(
      "insert into finds (player_id, client_id, h3) values ($1, $2, $3) returning id",
      [player.id, "6f1c2a3e-1b2c-4d5e-8f90-1234567890ab", "89195da49b7ffff"],
    );
    await db.query("insert into loot (player_id, find_id, kind, loot_id, name) values ($1, $2, $3, $4, $5)", [
      player.id,
      find.id,
      "badge",
      "cone-badge",
      "Cone Badge",
    ]);

    await resetDb(db);

    for (const table of ["players", "finds", "loot"]) {
      const [{ count }] = await db.query<{ count: number }>(`select count(*)::int as count from ${table}`);
      expect({ table, count }).toEqual({ table, count: 0 });
    }
    expect(await migrate(db)).toEqual([]);
    const again = await getOrCreatePlayer(db, "device-a");
    expect(again.deviceId).toBe("device-a");
  });
});
