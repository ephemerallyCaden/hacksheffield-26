// Plain JavaScript so `npm run db:migrate` (tools/db/migrate.mjs) can run it with Node alone; types in migrations.d.mts.
import "server-only";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";

const MIGRATION_FILE = /^\d+_[a-z0-9_]+\.sql$/;

export const MIGRATIONS_DIR = path.join(process.cwd(), "migrations");

export function postgresDb(url) {
  const sql = postgres(url, { onnotice: () => {} });
  return {
    query: async (text, params = []) => [...(await sql.unsafe(text, params))],
    exec: async (text) => {
      await sql.unsafe(text);
    },
    transaction: (fn) => sql.begin((tx) => fn(transactionDb(tx))),
    close: () => sql.end(),
  };
}

/** A postgres.js transaction as a `Db`; a transaction opened inside it joins it. */
function transactionDb(tx) {
  const db = {
    query: async (text, params = []) => [...(await tx.unsafe(text, params))],
    exec: async (text) => {
      await tx.unsafe(text);
    },
    transaction: (fn) => fn(db),
    close: async () => {},
  };
  return db;
}

export async function migrate(db, dir = MIGRATIONS_DIR) {
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const applied = new Set((await db.query("select name from schema_migrations")).map((row) => row.name));
  const pending = readdirSync(dir)
    .filter((name) => MIGRATION_FILE.test(name) && !applied.has(name))
    .sort();
  for (const name of pending) {
    const body = readFileSync(path.join(dir, name), "utf8");
    await db.exec(`begin;\n${body}\ninsert into schema_migrations (name) values ('${name}');\ncommit;`);
  }
  return pending;
}
