import { rmSync } from "node:fs";

/** Removes the snapshot dir playwright.config.ts gave the server, so a run leaves no find snapshots behind. */
export default function globalTeardown(): void {
  const dir = process.env.E2E_SNAPSHOT_DIR;
  if (dir) rmSync(dir, { recursive: true, force: true });
}
