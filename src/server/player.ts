import "server-only";
import type { EnvSource } from "@/server/env";

export type PlayerOptions = {
  /** The route writes data: also require `X-App-Secret` to match `APP_SHARED_SECRET` (AGENTS.md C6). */
  write?: boolean;
  /** Where `APP_SHARED_SECRET` is read from; defaults to `process.env`. */
  env?: EnvSource;
};

/**
 * Identifies the calling device player from `X-Device-Id` (a UUID).
 * Returns `{ deviceId }`, or a 401 `Response` the route handler returns as-is.
 */
export function requirePlayer(req: Request, options: PlayerOptions = {}): Response | { deviceId: string } {
  void req;
  void options;
  throw new Error("not implemented");
}
