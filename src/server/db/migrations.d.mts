import "server-only";

/** A database connection: Postgres in production, PGlite in tests and the in-memory fallback. */
export interface Db {
  /** Runs one SQL statement with `$1`-style parameters and returns its rows. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs a script of one or more statements without parameters. */
  exec(sql: string): Promise<void>;
  /** Runs `fn` in one transaction: everything it writes through `tx` commits together, or none of it does if it throws. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** The `migrations/` directory at the project root. */
export const MIGRATIONS_DIR: string;

/** Connects to the Postgres database at `url`. */
export function postgresDb(url: string): Db;

/** Applies every migration in `dir` that hasn't run yet, in file-name order, and returns the names it applied. */
export function migrate(db: Db, dir?: string): Promise<string[]>;
