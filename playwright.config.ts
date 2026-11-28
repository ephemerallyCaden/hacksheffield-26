import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: "list",
  use: { baseURL, trace: "off" },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npm run dev",
    url: `${baseURL}/play`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { DEMO_MODE: "fixtures", PORT: String(port), NEXT_TELEMETRY_DISABLED: "1" },
  },
});
