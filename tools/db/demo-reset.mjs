// `npm run demo:reset` (#510): puts the demo phone, on USB, back at its seeded mid-game start (#398) in one step, as a
// new player, in the database at DATABASE_URL (read from .env if present). It prints a short summary only, never the
// device id or a secret (AGENTS.md C1). adb, the database and the clock are injected, so the tests run the steps on
// fakes; types in demo-reset.d.mts.
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { postgresDb } from "../../src/server/db/migrations.mjs";
import { seedDemoDevice } from "../../src/server/demo-seed.mjs";

export const APP_PACKAGE = "com.locals.mobile";
export const WAIT_MS = 60_000;
/** How often the database is asked for the new player while the app starts. */
const POLL_MS = 1_000;
/** Opens the app as its launcher icon does, without naming its activity. */
const LAUNCH = ["shell", "monkey", "-p", APP_PACKAGE, "-c", "android.intent.category.LAUNCHER", "1"];
const NO_PHONE =
  "Plug the demo phone in by USB with USB debugging on, unlock it and accept \"Allow USB debugging?\", then check " +
  "`adb devices`; with more than one device, choose the phone with ANDROID_SERIAL=<serial>.";

/** The newest real (non-demo) player created at or after `since`, the moment before the clear: the phone's new one. */
export function chooseNewPlayer(players, since) {
  let newest = null;
  for (const player of players) {
    if (player.demo || player.createdAt < since) continue;
    if (!newest || player.createdAt > newest.createdAt) newest = player;
  }
  return newest?.deviceId ?? null;
}

async function players(db) {
  const rows = await db.query("select device_id, demo, created_at from players");
  return rows.map((row) => ({ deviceId: row.device_id, demo: row.demo, createdAt: new Date(row.created_at) }));
}

/** The phone's new player, asked for every POLL_MS until WAIT_MS after the launch. */
async function waitForNewPlayer(db, since, clock) {
  const deadline = clock.now() + WAIT_MS;
  for (;;) {
    const deviceId = chooseNewPlayer(await players(db), since);
    if (deviceId) return deviceId;
    if (clock.now() >= deadline) {
      throw new Error(
        `No new player appeared within ${WAIT_MS / 1000} s, so nothing was seeded. Check that the app reaches the server ` +
          "(Debug → Check server) and that DATABASE_URL is the server's database, then run it again.",
      );
    }
    await clock.sleep(POLL_MS);
  }
}

async function launch(adb) {
  const output = await adb(LAUNCH);
  if (/monkey aborted|No activities found/i.test(output)) {
    throw new Error(`Could not open the app: is ${APP_PACKAGE} installed on the phone?`);
  }
}

/**
 * The steps, in order: a phone must be connected; clear the app; launch it; wait for its new player; seed that player;
 * force-stop and relaunch the app. Rejects with a clear message when no phone is connected or no new player appears.
 */
export async function resetDemoPhone({ adb, db, clock, log }) {
  const state = await adb(["get-state"]).then(
    (output) => output.trim(),
    (error) => (error instanceof Error ? error.message : String(error)).split("\n")[0],
  );
  if (state !== "device") throw new Error(`No phone connected (adb: ${state}). ${NO_PHONE}`);

  // The database's clock, not the laptop's, dates the new player's row.
  const [{ now }] = await db.query("select now() as now");
  const since = new Date(now);
  const cleared = await adb(["shell", "pm", "clear", APP_PACKAGE]);
  if (!cleared.includes("Success")) throw new Error(`Could not clear the app's data: is ${APP_PACKAGE} installed on the phone?`);
  await launch(adb);
  log(`Cleared the app and opened it; waiting up to ${WAIT_MS / 1000} s for it to register its new player…`);

  const deviceId = await waitForNewPlayer(db, since, clock);
  const seeded = await seedDemoDevice(db, deviceId);
  await adb(["shell", "am", "force-stop", APP_PACKAGE]);
  await launch(adb);
  log(
    `The demo phone is back at its seeded start: its new player has ${seeded.finds} past finds, ${seeded.badges} badges ` +
      `and ${seeded.waypoints} Waypoints, and the app is open again.`,
  );
  return seeded;
}

const execFileAsync = promisify(execFile);

/** Runs adb on the laptop; rejects with adb's own message when it fails. */
async function runAdb(args) {
  try {
    const { stdout } = await execFileAsync("adb", args, { timeout: 30_000 });
    return stdout;
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("adb isn't installed or isn't on PATH (Android SDK platform-tools)");
    throw new Error(String(error.stderr || error.message).trim());
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Add it to .env (see .env.example).");
    process.exit(1);
  }
  const db = postgresDb(url);
  const clock = { now: () => Date.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };
  try {
    await resetDemoPhone({ adb: runAdb, db, clock, log: (line) => console.log(line) });
  } catch (error) {
    console.error(`demo:reset stopped: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
