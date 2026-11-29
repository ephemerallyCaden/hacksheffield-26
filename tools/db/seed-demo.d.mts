import type { Db } from "../../src/server/db/migrations.mjs";

/** Writes the demo players, replacing any already there (so a re-run adds nothing new), and counts what it wrote. */
export function seedDemo(db: Db): Promise<{ players: number; finds: number; badges: number }>;

/** Deletes every demo player and every row that belongs to one, and counts the players it removed. */
export function removeDemo(db: Db): Promise<{ players: number }>;
