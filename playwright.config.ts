import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);
const baseURL = `http://127.0.0.1:${port}`;
/** Test-only, never a real key (AGENTS.md C1): the server requires it as X-App-Secret on writes. */
const appSecret = "demo-smoke-test-shared-secret";
// The workers load this config again and inherit the env, so they reuse the runner's dir. e2e/global-teardown.ts removes it.
const snapshotDir = (process.env.E2E_SNAPSHOT_DIR ??= mkdtempSync(path.join(tmpdir(), "demo-snapshots-")));

export default defineConfig({
  testDir: "e2e",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: "list",
  globalTeardown: "./e2e/global-teardown.ts",
  use: { baseURL, trace: "off", extraHTTPHeaders: { "X-App-Secret": appSecret } },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npm run dev",
    url: `${baseURL}/api/ping`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DEMO_MODE: "fixtures",
      PORT: String(port),
      NEXT_TELEMETRY_DISABLED: "1",
      // Empty beats a DATABASE_URL in .env, so the run always gets the in-memory database.
      DATABASE_URL: "",
      APP_SHARED_SECRET: appSecret,
      SNAPSHOT_DIR: snapshotDir,
    },
  },
});
