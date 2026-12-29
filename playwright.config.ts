import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3127";
// The Playwright worker has its own argv but inherits the npm script name.
const headed = process.env.npm_lifecycle_event === "test:e2e:headed";
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  retries: 0,
  timeout: 60000,
  expect: { timeout: 15000 },
  reporter: "list",
  use: {
    baseURL,
    channel: "chrome",
    viewport: { width: 1280, height: 840 },
    launchOptions: { slowMo: headed ? 700 : 0 },
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  webServer: {
    command: "node tests/e2e/server-env.mjs",
    env: { APP_ORIGINS: baseURL, TRUST_PROXY: "false" },
    url: baseURL + "/register",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
