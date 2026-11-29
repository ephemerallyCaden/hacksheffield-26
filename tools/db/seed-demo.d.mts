import type { Db } from "../../src/server/db/migrations.mjs";
import type { DemoDeviceSeed } from "../../src/server/demo-seed.mjs";

export type SeedDemoOptions = {
  /** A real device id (the phone's `X-Device-Id`) whose player also gets the demo device's past finds (#398). */
  device?: string;
};

/**
 * Writes the demo players, replacing any already there (so a re-run adds nothing new), and, given a device, that
 * device's past finds (replacing any it was seeded before); counts what it wrote.
 */
export function seedDemo(
  db: Db,
  options?: SeedDemoOptions,
): Promise<{ players: number; finds: number; badges: number; device?: DemoDeviceSeed }>;

/** Deletes every demo player and every row that belongs to one, and every seeded device's past finds; counts them. */
export function removeDemo(db: Db): Promise<{ players: number; deviceFinds: number }>;
