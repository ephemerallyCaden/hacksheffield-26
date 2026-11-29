import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { createMemoryDb, getOrCreatePlayer, migrate, type Db } from "@/server/db";
import { resetDb } from "@/server/db/testing";
import { chooseNewPlayer, resetDemoPhone, type Adb, type Clock } from "./demo-reset.mjs";

const APP = "com.locals.mobile";
const GET_STATE = ["get-state"];
const CLEAR = ["shell", "pm", "clear", APP];
const LAUNCH = ["shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1"];
const FORCE_STOP = ["shell", "am", "force-stop", APP];
/** The phone's device id before the clear, and the one its app makes on the first launch after it. */
const OLD_DEVICE = "0d6f2c3b-4a5e-4f70-8b9c-1d2e3f4a5b6c";
const NEW_DEVICE = "9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d";

let db: Db;

/** How many of #398's seeded past finds the player of `deviceId` has. */
async function seededFinds(deviceId: string): Promise<number> {
  const [row] = await db.query<{ count: number }>(
    "select count(*)::int as count from finds f join players p on p.id = f.player_id where p.device_id = $1 and f.demo",
    [deviceId],
  );
  return row!.count;
}

/**
 * The phone on USB as adb sees it, with the clock the command waits on: `pm clear` wipes the app's device id, and the
 * app's first launch after it registers a new player (its first GET /api/me) `registersAfterMs` of waiting later, or
 * never when null (it can't reach the server).
 */
function fakePhone({ connected = true, registersAfterMs = 3_000 }: { connected?: boolean; registersAfterMs?: number | null } = {}) {
  const commands: string[][] = [];
  let now = 0;
  let cleared = false;
  let registersAt: number | null = null;
  let seededWhenStopped: number | null = null;

  async function appRuns() {
    if (registersAt === null || now < registersAt) return;
    registersAt = null;
    await getOrCreatePlayer(db, NEW_DEVICE);
  }

  const adb: Adb = async (args) => {
    commands.push(args);
    const command = args.join(" ");
    if (command === GET_STATE.join(" ")) {
      if (!connected) throw new Error("error: no devices/emulators found");
      return "device\n";
    }
    if (command === CLEAR.join(" ")) {
      cleared = true;
      return "Success\n";
    }
    if (command === LAUNCH.join(" ")) {
      if (cleared && registersAfterMs !== null && registersAt === null) registersAt = now + registersAfterMs;
      cleared = false;
      await appRuns();
      return "Events injected: 1\n";
    }
    if (command === FORCE_STOP.join(" ")) {
      seededWhenStopped = await seededFinds(NEW_DEVICE);
      return "";
    }
    throw new Error(`unexpected adb ${command}`);
  };

  const clock: Clock = {
    now: () => now,
    sleep: async (ms) => {
      now += ms;
      await appRuns();
    },
  };
  return { adb, clock, commands, waited: () => now, seededWhenStopped: () => seededWhenStopped };
}

beforeAll(async () => {
  db = await createMemoryDb();
  await migrate(db);
}, 30_000);

beforeEach(async () => {
  await resetDb(db);
  await db.query("insert into players (device_id, created_at) values ($1, now() - interval '1 day')", [OLD_DEVICE]);
});

afterAll(async () => {
  await db?.close();
});

describe("npm run demo:reset (#510)", () => {
  test("npm run demo:reset clears the app on the phone, launches it, waits for the new player it registers, seeds that player with the demo history (#398), then force-stops and relaunches the app, printing only a short summary without the device id", async () => {
    const scripts = JSON.parse(readFileSync(path.join(process.cwd(), "package.json"), "utf8")).scripts as Record<string, string>;
    expect(scripts["demo:reset"], "the npm script reads DATABASE_URL from .env").toMatch(/--env-file-if-exists=\.env tools\/db\/demo-reset\.mjs/);

    const phone = fakePhone({ registersAfterMs: 3_000 });
    const lines: string[] = [];
    const seeded = await resetDemoPhone({ adb: phone.adb, db, clock: phone.clock, log: (line) => lines.push(line) });

    expect(phone.commands, "the steps, in order").toEqual([GET_STATE, CLEAR, LAUNCH, FORCE_STOP, LAUNCH]);
    expect(phone.waited(), "it waited for the app to register").toBeGreaterThanOrEqual(3_000);
    expect(seeded.finds).toBeGreaterThan(0);
    expect(phone.seededWhenStopped(), "the new player is seeded before the app is force-stopped and relaunched").toBe(seeded.finds);
    expect(await seededFinds(OLD_DEVICE), "the player from before the clear is left alone").toBe(0);

    expect(lines.length, "a short summary").toBeLessThanOrEqual(2);
    expect(lines.join("\n")).toMatch(new RegExp(`${seeded.finds} past finds`));
    for (const deviceId of [NEW_DEVICE, OLD_DEVICE]) expect(lines.join("\n"), "never a device id").not.toContain(deviceId);
  });

  test("The phone's new player is the newest non-demo player created after the clear", () => {
    const since = new Date("2026-11-29T15:00:00Z");
    const at = (time: string) => new Date(`2026-11-29T${time}Z`);
    const players = [
      { deviceId: OLD_DEVICE, demo: false, createdAt: at("09:30:00") },
      { deviceId: "demo:kelham-kat", demo: true, createdAt: at("15:00:09") },
      { deviceId: "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9", demo: false, createdAt: at("15:00:02") },
      { deviceId: NEW_DEVICE, demo: false, createdAt: at("15:00:04") },
    ];
    expect(chooseNewPlayer(players, since)).toBe(NEW_DEVICE);
    expect(chooseNewPlayer(players.slice(0, 2), since), "no real player since the clear").toBeNull();
  });

  test("With no phone connected it stops with a clear message before clearing anything", async () => {
    const phone = fakePhone({ connected: false });
    await expect(resetDemoPhone({ adb: phone.adb, db, clock: phone.clock, log: () => {} })).rejects.toThrow(/No phone connected/);
    expect(phone.commands).toEqual([GET_STATE]);
  });

  test("If no new player appears within 60 s it stops with a clear message and seeds nothing", async () => {
    const phone = fakePhone({ registersAfterMs: null });
    await expect(resetDemoPhone({ adb: phone.adb, db, clock: phone.clock, log: () => {} })).rejects.toThrow(
      /No new player appeared within 60 s/,
    );
    expect(phone.waited()).toBeGreaterThanOrEqual(60_000);
    expect(phone.waited()).toBeLessThan(62_000);
    expect(phone.commands, "the app isn't stopped or relaunched").toEqual([GET_STATE, CLEAR, LAUNCH]);
    const [row] = await db.query<{ count: number }>("select count(*)::int as count from finds");
    expect(row!.count, "nothing seeded").toBe(0);
  });
});
