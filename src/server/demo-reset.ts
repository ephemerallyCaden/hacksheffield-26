import "server-only";
import type { DemoReset } from "../../contracts/demo-reset";
import type { Db } from "@/server/db";
import { resetDemoDevice } from "@/server/demo-seed.mjs";
import { loadEnv, type EnvSource } from "@/server/env";
import { requirePlayer } from "@/server/player";

export type DemoResetDeps = {
  db: Db;
  /** Where `DEMO_RESET_ENABLED`, `DEMO_RESET_DEVICES` and `APP_SHARED_SECRET` are read from; defaults to `process.env`. */
  env?: EnvSource;
};

function problem(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

/**
 * Who may reset to the demo start (#510, C6): nobody unless `DEMO_RESET_ENABLED=1` (404), then only a caller with its
 * device id and the app's shared secret (401) whose device id is in `DEMO_RESET_DEVICES` (403). Returns `{ deviceId }`,
 * or the `Response` the route returns as-is. Neither the device id nor the secret is ever logged.
 */
export function demoResetCaller(req: Request, env: EnvSource = process.env): Response | { deviceId: string } {
  const { DEMO_RESET_ENABLED, DEMO_RESET_DEVICES = [] } = loadEnv(env);
  if (DEMO_RESET_ENABLED !== "1") return problem(404, "Not found");
  const caller = requirePlayer(req, { write: true, env });
  if (caller instanceof Response) return caller;
  if (!DEMO_RESET_DEVICES.includes(caller.deviceId.toLowerCase())) {
    console.warn("[demo] Reset to demo start refused: the calling device isn't in DEMO_RESET_DEVICES");
    return problem(403, "This device can't reset to the demo start");
  }
  return caller;
}

/**
 * Handles POST /api/demo/reset (#510): behind `demoResetCaller`'s gate, `resetDemoDevice` puts the player of the
 * authenticated `X-Device-Id` (never one named in the body) back at the seeded start. Returns `DemoReset`.
 */
export async function handlePostDemoReset(req: Request, deps: DemoResetDeps): Promise<Response> {
  const caller = demoResetCaller(req, deps.env);
  if (caller instanceof Response) return caller;
  const seeded = await resetDemoDevice(deps.db, caller.deviceId);
  console.info(
    `[demo] reset a device's player to the demo start: ${seeded.finds} past finds, ${seeded.badges} badges and ${seeded.waypoints} Waypoints`,
  );
  return Response.json(seeded satisfies DemoReset);
}
