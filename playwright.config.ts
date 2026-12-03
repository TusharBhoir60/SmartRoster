import { defineConfig } from "@playwright/test";

const browserDb = process.env.BROWSER_DATABASE_URL;
if (!browserDb) throw new Error("Set BROWSER_DATABASE_URL to a migrated, dedicated local smartroster_browser database.");
const target = new URL(browserDb);
if (!["127.0.0.1", "localhost", "[::1]"].includes(target.hostname) || !/^\/smartroster_browser(?:_[a-z0-9]+)?$/.test(target.pathname)) {
  throw new Error("Browser tests require a local database named smartroster_browser.");
}

const origin = "http://localhost:3107";
const channel = process.env.BROWSER_CHANNEL;
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  timeout: 45_000,
  reporter: "list",
  use: { baseURL: origin, channel, viewport: { width: 1360, height: 900 }, trace: "retain-on-failure" },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3107",
    url: origin, timeout: 30_000, reuseExistingServer: false,
    env: { DATABASE_URL: browserDb },
  },
});
