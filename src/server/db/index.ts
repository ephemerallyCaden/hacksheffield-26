import "server-only";
import type { Transaction } from "@electric-sql/pglite";
import { loadEnv, type Env } from "@/server/env";
import { migrate, postgresDb, type Db } from "./migrations.mjs";

export { migrate, type Db };

export interface Player {
  id: string;
  deviceId: string;
}

export interface OpenDatabaseOptions {
  env: Env;
  log?: (message: string) => void;
}

/**
 * A fresh, empty in-memory PGlite database with no migrations applied. PGlite runs one transaction at a time, so
 * transactions that lock a row (`for update`) serialise here as they do on Postgres (#465).
 */
export async function createMemoryDb(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = await PGlite.create();
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await pg.query<T>(sql, params)).rows,
    exec: async (sql: string) => {
      await pg.exec(sql);
    },
    transaction: (fn) => pg.transaction((tx) => fn(transactionDb(tx))),
    close: () => pg.close(),
  };
}

/** A PGlite transaction as a `Db`; a transaction opened inside it joins it. */
function transactionDb(tx: Transaction): Db {
  const db: Db = {
    query: async <T>(sql: string, params: unknown[] = []) => (await tx.query<T>(sql, params)).rows,
    exec: async (sql: string) => {
      await tx.exec(sql);
    },
    transaction: (fn) => fn(db),
    close: async () => {},
  };
  return db;
}

/**
 * Opens the server database: Postgres at `DATABASE_URL`, or, when it is unset and `DEMO_MODE=fixtures`,
 * an in-memory PGlite with the migrations applied (logged as "using in-memory database", AGENTS.md C2). With
 * `DEMO_DEVICE_ID` set, that in-memory database starts the demo phone's player mid-game (#398), logged as `[demo]`.
 */
export async function openDatabase({ env, log = console.info }: OpenDatabaseOptions): Promise<Db> {
  if (env.DATABASE_URL) return postgresDb(env.DATABASE_URL);
  if (env.DEMO_MODE !== "fixtures") {
    throw new Error("DATABASE_URL is not set. Set it in .env, or run with DEMO_MODE=fixtures. See .env.example.");
  }
  const db = await createMemoryDb();
  await migrate(db);
  log("using in-memory database");
  if (env.DEMO_DEVICE_ID) {
    const { seedDemoDevice } = await import("@/server/demo-seed.mjs");
    const { finds, badges, waypoints } = await seedDemoDevice(db, env.DEMO_DEVICE_ID);
    log(`[demo] DEMO_DEVICE_ID starts mid-game: seeded ${finds} past finds, ${badges} badges and ${waypoints} Waypoints`);
  }
  return db;
}

const shared = globalThis as typeof globalThis & { __serverDb?: Promise<Db> };

/**
 * The one server database every route uses, opened on first use from `process.env`. It lives on `globalThis`
 * so that route modules (and Next.js dev reloads) share it: an in-memory PGlite is otherwise one per module.
 */
export function serverDb(): Promise<Db> {
  shared.__serverDb ??= openDatabase({ env: loadEnv() });
  return shared.__serverDb;
}

/** Returns the player for a device id, creating it on first sight. */
export async function getOrCreatePlayer(db: Db, deviceId: string): Promise<Player> {
  const [row] = await db.query<{ id: string; device_id: string }>(
    `insert into players (device_id) values ($1)
     on conflict (device_id) do update set device_id = excluded.device_id
     returning id, device_id`,
    [deviceId],
  );
  return { id: row.id, deviceId: row.device_id };
}
