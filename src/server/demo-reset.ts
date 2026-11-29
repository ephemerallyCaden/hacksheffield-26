import "server-only";
import type { Db } from "@/server/db";
import type { EnvSource } from "@/server/env";

export type DemoResetDeps = {
  db: Db;
  /** Where `DEMO_RESET_ENABLED`, `DEMO_RESET_DEVICES` and `APP_SHARED_SECRET` are read from; defaults to `process.env`. */
  env?: EnvSource;
};

/**
 * Who may reset to the demo start (#510, C6): nobody unless `DEMO_RESET_ENABLED=1` (404), then only a caller with its
 * device id and the app's shared secret (401) whose device id is in `DEMO_RESET_DEVICES` (403). Returns `{ deviceId }`,
 * or the `Response` the route returns as-is.
 */
export function demoResetCaller(req: Request, env: EnvSource = process.env): Response | { deviceId: string } {
  throw new Error(`not implemented: demoResetCaller(${req.method}, ${Object.keys(env).length} env keys)`);
}

/** Handles POST /api/demo/reset: puts the calling device's own player back at the seeded start (#398). */
export async function handlePostDemoReset(req: Request, deps: DemoResetDeps): Promise<Response> {
  throw new Error(`not implemented: handlePostDemoReset(${req.method}, ${typeof deps.db})`);
}
