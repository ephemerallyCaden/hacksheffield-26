import "server-only";
import type { Db } from "@/server/db";

/**
 * Empties every table in a migrated database while keeping its schema and migration history, so a test file
 * can boot and migrate one in-memory PGlite in `beforeAll` and still give each test a clean database (#140).
 */
export async function resetDb(db: Db): Promise<void> {
  const tables = await db.query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name <> 'schema_migrations'",
  );
  if (tables.length === 0) return;
  const names = tables.map((row) => `"${row.table_name}"`).join(", ");
  await db.exec(`truncate table ${names} restart identity cascade`);
}
