import { mockLogin } from "./helpers/mock-login";
import { test, expect } from "@playwright/test";
import { viewports } from "./helpers/viewports";
import { checkLoginStates } from "./helpers/login-layout";

for (const [width, height] of [
  [320, 568],
  [390, 420],
  [568, 320],
]) {
  test(`login keyboard failure message is fully visible at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const mock = await mockLogin(page, 503);
    mock.release();
    await page.goto("/login");
    await page.locator("#email").fill("test@example.com");
    await page.locator("#password").fill("Fictional test password");
    await page.keyboard.press("Enter");
    const status = page.locator("form").getByRole("alert");
    await expect(status).toContainText("temporarily unavailable");
    await expect(status).toBeFocused();
    await expect(status).toBeInViewport({ ratio: 1 });
  });
}

for (const [width, height] of [
  [320, 568],
  [390, 420],
]) {
  for (const address of ["invalid", "unavailable"]) {
    test(`login respects Tab during pending ${address} response at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      const mock = await mockLogin(page, address === "invalid" ? 401 : 503);
      await page.goto("/login");
      await page.locator("#email").fill(address + "@example.com");
      await page.locator("#password").fill("Fictional test password");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("status")).toHaveText("Logging in...");
      await page.keyboard.press("Tab");
      const create = page.getByRole("link", { name: "Create an account" });
      await expect(create).toBeFocused();
      await expect(create).toBeInViewport({ ratio: 0.95 });
      mock.release();
      if (address === "invalid") {
        await expect(page.locator("form").getByRole("alert")).toContainText(
          "Incorrect email or password",
        );
      } else {
        await expect(page.locator("form").getByRole("alert")).toContainText(
          "temporarily unavailable",
        );
      }
      await expect(create).toBeFocused();
      await expect(create).toBeInViewport({ ratio: 1 });
    });
  }
}

const enlarged = [
  [320, 568],
  [768, 800],
  [1024, 720],
  [1024, 600],
  [1152, 648],
  [1280, 600],
] as const;

for (const scale of [100, 200]) {
  for (const [width, height] of scale === 100 ? viewports : enlarged) {
    test(`login at ${width}x${height} with ${scale}% text`, async ({
      page,
    }, info) => {
      const photos: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes("ceremony.jpg")) photos.push(request.url());
      });
      await page.setViewportSize({ width, height });
      await page.goto("/login");
      await expect(page.locator("#email")).toBeEnabled();
      if (scale === 200) {
        await page.addStyleTag({ content: "html { font-size: 200% }" });
        await expect(page.locator("html")).toHaveCSS("font-size", "32px");
        await expect(page.locator("h1")).toHaveCSS(
          "font-size",
          width >= 1024 ? "72px" : "64px",
        );
      }
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const home = page.getByRole("link", { name: "Back to home" });
      await expect(home.locator("span")).toHaveCSS(
        "position",
        width < 374 ? "absolute" : "static",
      );
      const aside = page.locator("aside");
      if (width >= 1024) {
        await expect(aside).toBeVisible();
        await expect
          .poll(() =>
            aside
              .locator("img")
              .evaluate((img: HTMLImageElement) => img.naturalWidth),
          )
          .toBeGreaterThan(1);
        expect(photos.length).toBeGreaterThan(0);
        expect(
          await aside.evaluate(
            (el) =>
              el.getBoundingClientRect().width /
              document.documentElement.clientWidth,
          ),
        ).toBeCloseTo(0.48, 2);
        await expect(aside.locator("p")).toHaveCount(2);
        for (const line of await aside.locator("p").all()) {
          await expect(line).toBeInViewport({ ratio: 0.99 });
          expect(
            await line.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          ).toBe(true);
        }
      } else {
        await expect(aside).toBeHidden();
        expect(photos).toEqual([]);
      }
      if ([390, 1440].includes(width) || (scale === 200 && height <= 600))
        await page.screenshot({
          path: info.outputPath("login.png"),
          fullPage: true,
          animations: "disabled",
        });
      await checkLoginStates(page);
    });
  }
}
