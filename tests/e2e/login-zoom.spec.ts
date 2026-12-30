import { test, expect, chromium } from "@playwright/test";
import { checkLoginStates } from "./helpers/login-layout";

test("login reflows at 200% Chrome browser zoom", async ({
  baseURL,
  headless,
}, info) => {
  // An empty profile path keeps Chrome's zoom preference isolated and temporary.
  const context = await chromium.launchPersistentContext("", {
    channel: "chrome",
    headless,
    viewport: null,
    baseURL,
    args: ["--window-size=1280,900"],
  });
  try {
    const page = context.pages()[0];
    await page.goto("/login");
    const metrics = () =>
      page.evaluate(() => ({ width: innerWidth, ratio: devicePixelRatio }));
    const original = await metrics();
    await expect(page.locator("aside")).toBeVisible();
    const settings = await context.newPage();
    await settings.goto("chrome://settings/appearance");
    const zoom = settings.locator("select#zoomLevel");
    await expect(zoom).toHaveValue("1");
    await zoom.selectOption("2");
    await settings.close();
    await page.bringToFront();
    await expect
      .poll(async () => (await metrics()).ratio / original.ratio)
      .toBeCloseTo(2, 2);
    expect(
      Math.abs((await metrics()).width - original.width / 2),
    ).toBeLessThanOrEqual(1);
    await expect(page.locator("aside")).toBeHidden();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({
      path: info.outputPath("login-zoom.png"),
      fullPage: true,
    });
    await checkLoginStates(page);
  } finally {
    await context.close();
  }
});
