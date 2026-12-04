import { defineConfig } from "@playwright/test";
import { assertSafeLocalDbUrl } from "./tests/qa-db-safety";

const browserDb = assertSafeLocalDbUrl(process.env.BROWSER_DATABASE_URL, "smartroster_browser");
const origin = "http://localhost:3108";
const channel = process.env.BROWSER_CHANNEL;

export default defineConfig({
  testDir: "./tests",
  testMatch: "qa-e2e.spec.ts",
  workers: 1,
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL: origin,
    channel,
    viewport: { width: 1360, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3108",
    url: origin,
    timeout: 30_000,
    reuseExistingServer: false,
    env: { DATABASE_URL: browserDb },
  },
});
