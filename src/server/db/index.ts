import "server-only";
import type { Env } from "@/server/env";

/** A database connection: Postgres in production, PGlite in tests and the in-memory fallback. */
export interface Db {
  /** Runs one SQL statement with `$1`-style parameters and returns its rows. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

export interface Player {
  id: string;
  deviceId: string;
}

export interface OpenDatabaseOptions {
  env: Env;
  log?: (message: string) => void;
}

/** A fresh, empty in-memory PGlite database with no migrations applied. */
export const createMemoryDb: () => Promise<Db> = async () => {
  throw new Error("not implemented");
};

/** Applies every migration in `migrations/` that hasn't run yet. */
export const migrate: (db: Db) => Promise<void> = async () => {
  throw new Error("not implemented");
};

/**
 * Opens the server database: Postgres at `DATABASE_URL`, or, when it is unset and `DEMO_MODE=fixtures`,
 * an in-memory PGlite with the migrations applied (logged as "using in-memory database").
 */
export const openDatabase: (options: OpenDatabaseOptions) => Promise<Db> = async () => {
  throw new Error("not implemented");
};

/** Returns the player for a device id, creating it on first sight. */
export const getOrCreatePlayer: (db: Db, deviceId: string) => Promise<Player> = async () => {
  throw new Error("not implemented");
};
