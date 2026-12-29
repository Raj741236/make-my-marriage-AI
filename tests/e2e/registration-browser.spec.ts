import { test, expect } from "@playwright/test";
import { checkLayout } from "./helpers/viewports";
import {
  mockRegistration,
  sampleEmail,
  samplePassword,
} from "./helpers/mock-registration";
import {
  fillRegistration,
  submitButton,
  successHeading,
  expectRetained,
} from "./helpers/registration-form";

for (const width of [320, 1280]) {
  test(
    "reduced motion, duplicate email and recovery at " + width + "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const mock = await mockRegistration(page, 409, 503, 201);
      await fillRegistration(page, sampleEmail, samplePassword);
      await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
      const submit = submitButton(page);
      try {
        await submit.click();
        const pending = page.getByRole("button", {
          name: /Creating your account/,
        });
        await expect(pending).toBeDisabled();
        await expect(pending.locator("svg")).toHaveCSS(
          "animation-name",
          "none",
        );
        await expect(page.getByRole("status")).toContainText(
          "Creating your account",
        );
        await checkLayout(page);
      } finally {
        mock.release();
      }
      const email = page.locator("#email");
      await expect(email).toBeFocused();
      await expect(page.getByRole("status")).toBeEmpty();
      await expect(email).toHaveAccessibleDescription(/already exists/);
      await expectRetained(page, sampleEmail, samplePassword);
      await checkLayout(page);
      const correctedEmail = "different@example.com";
      await email.fill(correctedEmail);
      await submit.click();
      const banner = page.locator("form").getByRole("alert");
      await expect(banner).toBeFocused();
      await expect(banner).toContainText("temporarily unavailable");
      await checkLayout(page);
      await submit.click();
      await expect(successHeading(page)).toBeFocused();
      await checkLayout(page);
      await expect(
        page.getByRole("link", { name: "Back to homepage" }),
      ).toHaveAttribute("href", "/");
      mock.verify([sampleEmail, correctedEmail, correctedEmail]);
    },
  );
}

test("home navigation and FAQ work with smooth scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const warnings: string[] = [];
  page.on("console", (msg) => {
    if (
      /invalid "position"|Largest Contentful Paint|missing-data-scroll-behavior/.test(
        msg.text(),
      )
    )
      warnings.push(msg.text());
  });
  await page.goto("/register");
  await expect(submitButton(page)).toBeEnabled();
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "smooth");
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL("/");
  await page
    .locator("header")
    .getByRole("link", { name: "FAQ", exact: true })
    .click();
  await expect(page).toHaveURL(/#faq$/);
  const question = page.locator("#faq summary").first();
  await expect(question).toBeInViewport();
  await question.click();
  await expect(page.locator("#faq details").first().locator("p")).toBeVisible();
  expect(warnings).toEqual([]);
});
