import { test, expect } from "@playwright/test";
import { scan } from "./helpers/accessibility";
import {
  mockRegistration,
  sampleEmail,
  samplePassword,
} from "./helpers/mock-registration";
import { submitButton, successHeading } from "./helpers/registration-form";

for (const width of [375, 1280]) {
  test(
    "WCAG checks across form states at " + width + "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 840 });
      const mock = await mockRegistration(page, 503, 201);
      mock.release();
      await page.goto("/register");
      const submit = submitButton(page);
      await expect(submit).toBeEnabled();
      await scan(page, "initial");
      await submit.click();
      await expect(page.locator("[aria-invalid=true]")).toHaveCount(5);
      for (const field of await page.locator("[aria-invalid=true]").all()) {
        await expect(field).toHaveAccessibleDescription(/.+/);
      }
      await scan(page, "invalid");
      await page.locator("#name").fill("Sample Planner");
      await page.locator("#email").fill(sampleEmail);
      await page.locator("#password").fill(samplePassword);
      await page.locator("#confirm-password").fill(samplePassword);
      await page.locator("#accepted").check();
      await submit.click();
      await expect(page.locator("form").getByRole("alert")).toBeFocused();
      await scan(page, "server error");
      await submit.click();
      await expect(successHeading(page)).toBeFocused();
      await scan(page, "success");
      mock.verify();
    },
  );
}

test("keyboard only registration with forward and reverse focus", async ({
  page,
}) => {
  const mock = await mockRegistration(page, 201);
  mock.release();
  await page.goto("/register");
  await expect(submitButton(page)).toBeEnabled();
  async function tab(selector: string, reverse = false) {
    await page.keyboard.press(reverse ? "Shift+Tab" : "Tab");
    const control = page.locator(selector);
    await expect(control).toBeFocused({ timeout: 3000 });
    await expect(control).toHaveCSS("outline-style", "solid");
    await expect(control).toBeInViewport();
  }
  await tab("header a:first-child");
  await tab('header [aria-label="Back to home"]');
  await tab("#name");
  await page.keyboard.type("Sample Planner");
  await tab("#email");
  await page.keyboard.type(sampleEmail);
  await tab("#password");
  await page.keyboard.type(samplePassword);
  await tab('button[aria-controls="password"]');
  await page.keyboard.press("Enter");
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await page.keyboard.press("Enter");
  await tab("#confirm-password");
  await page.keyboard.type(samplePassword);
  await tab('button[aria-controls="confirm-password"]');
  await tab("#accepted");
  await page.keyboard.press("Space");
  await expect(page.locator("#accepted")).toBeChecked();
  await tab('a[href="/terms"]');
  await tab('a[href="/privacy"]');
  await tab('button[type="submit"]');
  await tab('a[href="/privacy"]', true);
  await tab('button[type="submit"]');
  await page.keyboard.press("Enter");
  await expect(successHeading(page)).toBeFocused();
  await tab('main a[href="/"]:not(header a)');
  mock.verify();
});
