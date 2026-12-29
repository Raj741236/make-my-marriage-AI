import { test, expect } from "@playwright/test";
import { viewports, checkLayout } from "./helpers/viewports";
import { submitButton, fillRegistration } from "./helpers/registration-form";
import {
  mockRegistration,
  sampleEmail,
  samplePassword,
} from "./helpers/mock-registration";

for (const [width, height] of viewports) {
  test(
    "registration layout " + width + "x" + height,
    async ({ page }, info) => {
      const photoRequests: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes("ceremony.jpg"))
          photoRequests.push(request.url());
      });
      await page.setViewportSize({ width, height });
      const mock = await mockRegistration(page);
      mock.release();
      await page.goto("/register");
      await expect(submitButton(page)).toBeEnabled();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const aside = page.locator("aside");
      const home = page.getByRole("link", { name: "Back to home" });
      await expect(home).toBeVisible();
      await expect(home.locator("span")).toHaveCSS(
        "position",
        width < 374 ? "absolute" : "static",
      );
      if (width >= 1024) {
        await expect(aside).toBeVisible();
        await expect
          .poll(() =>
            aside
              .locator("img")
              .evaluate((img: HTMLImageElement) => img.naturalWidth),
          )
          .toBeGreaterThan(1);
        const fraction = await aside.evaluate(
          (el) =>
            el.getBoundingClientRect().width /
            document.documentElement.clientWidth,
        );
        expect(fraction).toBeCloseTo(0.48, 2);
        expect(photoRequests.length).toBeGreaterThan(0);
      } else {
        await expect(aside).toBeHidden();
        expect(photoRequests).toHaveLength(0);
      }
      await checkLayout(page);
      if (width === 390 || width === 1440)
        await page.screenshot({
          path: info.outputPath("form.png"),
          fullPage: true,
          animations: "disabled",
        });
      await submitButton(page).click();
      await expect(page.locator("[aria-invalid=true]")).toHaveCount(5);
      await checkLayout(page);
      await submitButton(page).scrollIntoViewIfNeeded();
      await expect(submitButton(page)).toBeInViewport({ ratio: 0.95 });
      if (width >= 1024) await expect(aside).toBeInViewport({ ratio: 0.95 });
      mock.verify();
    },
  );
}

for (const [width, height] of [
  [1024, 720],
  [1024, 600],
  [1152, 648],
  [1280, 600],
]) {
  test(
    "desktop promotion at 200% text size " + width + "x" + height,
    async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/register");
      await page.addStyleTag({ content: "html {font-size:200%}" });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const aside = page.locator("aside");
      await expect(aside).toBeVisible();
      await expect(aside.locator("p")).toHaveCount(2);
      const clipped = await aside.evaluate((panel) => {
        const bounds = panel.getBoundingClientRect();
        return Array.from(panel.querySelectorAll("p"))
          .filter((p) => {
            const rect = p.getBoundingClientRect();
            return (
              rect.top < Math.max(0, bounds.top) - 1 ||
              rect.bottom > Math.min(innerHeight, bounds.bottom) + 1 ||
              rect.left < bounds.left - 1 ||
              rect.right > bounds.right + 1 ||
              p.scrollWidth > p.clientWidth + 1
            );
          })
          .map((p) => p.textContent);
      });
      expect(clipped).toEqual([]);
      await checkLayout(page);
    },
  );
}

test("200% text enlargement and long throttle guidance", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 800 });
  const mock = await mockRegistration(page, 429);
  mock.release();
  await fillRegistration(page, sampleEmail, samplePassword);
  await page.addStyleTag({ content: "html {font-size:200%}" });
  await submitButton(page).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Try again at",
  );
  await checkLayout(page);
  mock.verify();
});
