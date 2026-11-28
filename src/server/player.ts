import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { loadEnv, type EnvSource } from "@/server/env";

export type PlayerOptions = {
  /** The route writes data: also require `X-App-Secret` to match `APP_SHARED_SECRET` (AGENTS.md C6). */
  write?: boolean;
  /** Where `APP_SHARED_SECRET` is read from; defaults to `process.env`. */
  env?: EnvSource;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function unauthorized(error: string): Response {
  return Response.json({ error }, { status: 401 });
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Constant-time comparison: hashing both sides first gives equal lengths, so `timingSafeEqual` never throws. */
function secretsMatch(given: string, expected: string): boolean {
  return timingSafeEqual(digest(given), digest(expected));
}

/**
 * Identifies the calling device player from `X-Device-Id` (a UUID).
 * Returns `{ deviceId }`, or a 401 `Response` the route handler returns as-is.
 */
export function requirePlayer(req: Request, options: PlayerOptions = {}): Response | { deviceId: string } {
  const deviceId = req.headers.get("X-Device-Id");
  if (!deviceId) return unauthorized("Missing X-Device-Id header");
  if (!UUID.test(deviceId)) return unauthorized("X-Device-Id header must be a UUID");

  if (options.write) {
    const expected = loadEnv(options.env ?? process.env).APP_SHARED_SECRET;
    const given = req.headers.get("X-App-Secret");
    if (!expected || !given || !secretsMatch(given, expected)) {
      return unauthorized("Missing or invalid X-App-Secret header");
    }
  }

  return { deviceId };
}
