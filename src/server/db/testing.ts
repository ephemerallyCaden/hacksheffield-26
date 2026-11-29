import type { Db } from "@/server/db";

/**
 * Empties every table in a migrated database while keeping its schema and migration history, so a test file
 * can boot and migrate one in-memory PGlite in `beforeAll` and still give each test a clean database (#140).
 */
export async function resetDb(db: Db): Promise<void> {
  void db;
  throw new Error("not implemented");
}
