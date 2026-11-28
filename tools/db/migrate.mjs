// `npm run db:migrate`: applies migrations/ to the Postgres database at DATABASE_URL (read from .env if present).
import { migrate, postgresDb } from "../../src/server/db/migrations.mjs";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to .env (see .env.example).");
  process.exit(1);
}

const db = postgresDb(url);
try {
  const applied = await migrate(db);
  console.log(applied.length ? `applied ${applied.join(", ")}` : "database is up to date");
} finally {
  await db.close();
}
