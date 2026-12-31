import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3127";
// The Playwright worker has its own argv but inherits the npm script name.
const headed = process.env.npm_lifecycle_event === "test:e2e:headed";
const browserOnly =
  /(?:login-(?:layout|validation|states|responsive|accessibility|keyboard)|registration-(?:browser|responsive|accessibility)|validation|recovery)\.spec\.ts$/;
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  retries: 0,
  timeout: 60000,
  expect: { timeout: 15000 },
  reporter: "list",
  use: {
    baseURL,
    viewport: { width: 1280, height: 840 },
    launchOptions: { slowMo: headed ? 700 : 0 },
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  projects: [
    { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
    // Avoid fractional CSS breakpoint rounding on scaled Windows displays.
    {
      name: "firefox",
      testMatch: browserOnly,
      use: {
        browserName: "firefox",
        launchOptions: {
          firefoxUserPrefs: { "layout.css.devPixelsPerPx": "1.0" },
        },
      },
    },
    { name: "webkit", testMatch: browserOnly, use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "node tests/e2e/server-env.mjs",
    env: { APP_ORIGINS: baseURL, TRUST_PROXY: "false" },
    url: baseURL + "/register",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
