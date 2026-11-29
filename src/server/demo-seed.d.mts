import "server-only";
import type { Db } from "./db/migrations.mjs";

/** What seeding the demo device wrote: its past finds, the badges they dropped and the Waypoints they paid. */
export type DemoDeviceSeed = { finds: number; badges: number; waypoints: number };

/**
 * Gives the player of a real device id (created if new) the demo device's past finds (#398), replacing any it was
 * seeded before, and adds their Waypoints to its balance.
 */
export function seedDemoDevice(db: Db, deviceId: string): Promise<DemoDeviceSeed>;

/** Deletes every seeded device's past finds and their badges, takes back their Waypoints, and counts the finds. */
export function removeDemoDevices(db: Db): Promise<{ finds: number }>;
