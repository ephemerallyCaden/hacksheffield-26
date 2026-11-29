import type { Db } from "../../src/server/db/migrations.mjs";
import type { DemoDeviceSeed } from "../../src/server/demo-seed.mjs";

/** Runs `adb` with `args` on the laptop and resolves with what it printed; rejects with adb's error when it fails. */
export type Adb = (args: string[]) => Promise<string>;

/** Time in ms, and a wait: the system clock in the command, a fake one in tests (AGENTS.md T2). */
export type Clock = { now(): number; sleep(ms: number): Promise<void> };

/** A player as the command looks for the phone's new one. */
export type PlayerRow = { deviceId: string; demo: boolean; createdAt: Date };

export type DemoPhoneResetDeps = {
  adb: Adb;
  /** The database at `DATABASE_URL`. */
  db: Db;
  clock: Clock;
  /** Where the command's short summary goes; it never names a device or a secret (AGENTS.md C1). */
  log: (line: string) => void;
};

/** The app's Android package. */
export const APP_PACKAGE: string;

/** How long the app has to register its new player after the launch. */
export const WAIT_MS: number;

/** The newest real (non-demo) player created at or after `since`, the moment before the clear: the phone's new one. */
export function chooseNewPlayer(players: readonly PlayerRow[], since: Date): string | null;

/**
 * `npm run demo:reset` (#510): clears the app on the phone, launches it so it registers a new player, waits up to
 * `WAIT_MS` for that player in the database, seeds it with the demo device's past finds (#398), then force-stops and
 * relaunches the app. Rejects with a clear message when no phone is connected or no new player appears.
 */
export function resetDemoPhone(deps: DemoPhoneResetDeps): Promise<DemoDeviceSeed>;
